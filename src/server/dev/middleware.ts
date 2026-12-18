/**
 * @module middleware
 */

import { Middleware } from 'koa';
import { Service } from './Service';
import { decodeURI } from './utils/http';
import { getPaths } from './utils/paths';
import { UnionStats } from '/server/interface';
import { Context, FileService } from './interface';

function getFileServices(context: Context, paths: ReturnType<typeof getPaths>): FileService[] {
  const { options } = context;
  const services: FileService[] = [];

  // Get the file services.
  for (const [outputPath, publicPath] of paths) {
    services.push([publicPath, new Service(outputPath, options)]);
  }

  // Sort by public path specificity.
  services.sort(([left], [right]) => right.length - left.length);

  // Return services.
  return services;
}

function getFileServicesAsync(context: Context): Promise<{
  stats: UnionStats;
  paths: ReturnType<typeof getPaths>;
  services: FileService[];
}> {
  return new Promise(resolve => {
    const { stats, callbacks } = context;

    // Resolve file services.
    const setup = (stats: UnionStats): void => {
      const paths = getPaths(stats);

      resolve({
        stats,
        paths,
        services: getFileServices(context, paths)
      });
    };

    // Resolve immediately if stats exists.
    if (stats) {
      setup(stats);
    } else {
      // Otherwise, wait until bundle finished.
      callbacks.push(setup);
    }
  });
}

export async function middleware(context: Context): Promise<Middleware> {
  // Get the file services.
  const fileServices = await getFileServicesAsync(context);
  let { stats: currentStats, paths: currentPaths, services } = fileServices;

  // Middleware.
  return async (koaContext, next) => {
    const { stats } = context;

    if (stats != null && stats !== currentStats) {
      currentStats = stats;

      const paths = getPaths(stats);

      if (
        paths.length !== currentPaths.length ||
        paths.some(([outputPath, publicPath], index) => {
          const currentPath = currentPaths[index];

          return currentPath == null || outputPath !== currentPath[0] || publicPath !== currentPath[1];
        })
      ) {
        currentPaths = paths;
        services = getFileServices(context, paths);
      }
    }

    const { request } = koaContext;
    const pathname = decodeURI(request.path);

    // Pathname decode failed or includes null byte(s).
    if (pathname === -1 || pathname.includes('\0')) {
      return koaContext.throw(400);
    }

    // Get request method.
    const { method } = request;

    // Only support GET and HEAD (405).
    if (method === 'GET' || method === 'HEAD') {
      // Try to respond.
      for (const [publicPath, service] of services) {
        if (await service.respond(koaContext, pathname, publicPath)) {
          return;
        }
      }
    }

    // Not respond.
    await next();
  };
}
