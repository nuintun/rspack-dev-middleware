import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import Koa from 'koa';
import rspack from '@rspack/core';
import { createFsFromVolume, Volume } from 'memfs';
import { server } from '../esm/server/index.js';

function createCompiler(root) {
  const nodeEntry = join(root, 'node.js');
  const webEntry = join(root, 'web.js');
  const nodeOutput = join(root, 'node-output');
  const webOutput = join(root, 'web-output');

  mkdirSync(root, { recursive: true });
  writeFileSync(nodeEntry, 'module.exports = "node";');
  writeFileSync(webEntry, 'console.log("web");');

  const compiler = rspack([
    {
      name: 'node',
      mode: 'development',
      target: 'node',
      context: root,
      entry: nodeEntry,
      output: {
        path: nodeOutput,
        filename: 'node.js',
        publicPath: () => '/node/'
      }
    },
    {
      name: 'web',
      mode: 'development',
      target: 'web',
      context: root,
      entry: webEntry,
      output: {
        path: webOutput,
        filename: 'web.js',
        publicPath: '/web/'
      }
    }
  ]);

  if (compiler == null || !('compilers' in compiler)) {
    throw new TypeError('expected a MultiCompiler');
  }

  return { compiler, nodeOutput, webOutput };
}

function close(watching) {
  return new Promise((resolve, reject) => {
    watching.close(error => {
      if (error != null) {
        reject(error);
      } else {
        resolve();
      }
    });
  });
}

test('MultiCompiler watches Node and Web but serves only Web output', async () => {
  const root = mkdtempSync(join(tmpdir(), 'rspack-multi-compiler-'));
  const { compiler, nodeOutput, webOutput } = createCompiler(root);
  const [nodeCompiler, webCompiler] = compiler.compilers;
  const originalNodeOutputFileSystem = nodeCompiler.outputFileSystem;
  const writePaths = [];
  const statsResults = [];
  const fs = createFsFromVolume(new Volume());
  let middleware;
  let appServer;

  try {
    middleware = await server(compiler, {
      hot: false,
      fs,
      writeToDisk(path) {
        writePaths.push(path);
        return false;
      },
      onCompilationDone(stats) {
        statsResults.push(stats);
      }
    });

    assert.equal(nodeCompiler.outputFileSystem, originalNodeOutputFileSystem);
    assert.equal(webCompiler.outputFileSystem, fs);
    assert.equal(existsSync(join(nodeOutput, 'node.js')), true);
    assert.equal(fs.existsSync(join(webOutput, 'web.js')), true);
    assert.equal(statsResults.length, 1);
    assert.equal('stats' in statsResults[0], true);
    assert.equal(statsResults[0].stats.length, 2);
    assert.equal(writePaths.length > 0, true);
    assert.equal(writePaths.every(path => path.startsWith(webOutput)), true);

    const app = new Koa();
    app.use(middleware);
    appServer = app.listen(0);
    await new Promise(resolve => appServer.once('listening', resolve));
    const address = appServer.address();
    const webResponse = await fetch(`http://127.0.0.1:${address.port}/web/web.js`);
    const nodeResponse = await fetch(`http://127.0.0.1:${address.port}/node/node.js`);

    assert.equal(webResponse.status, 200);
    assert.equal(nodeResponse.status, 404);
    assert.match(await webResponse.text(), /web/);
  } finally {
    if (appServer != null) {
      appServer.closeAllConnections?.();
      await new Promise(resolve => appServer.close(resolve));
    }

    if (middleware != null) {
      await close(middleware);
    }

    rmSync(root, { recursive: true, force: true });
  }
});

test('HMR output configuration is applied to Web compiler only', async () => {
  const root = mkdtempSync(join(tmpdir(), 'rspack-multi-compiler-hot-'));
  const { compiler } = createCompiler(root);
  const [nodeCompiler, webCompiler] = compiler.compilers;
  const nodeHotUpdateChunkFilename = nodeCompiler.options.output.hotUpdateChunkFilename;
  const nodeHotUpdateMainFilename = nodeCompiler.options.output.hotUpdateMainFilename;
  let middleware;

  try {
    middleware = await server(compiler);

    assert.equal(nodeCompiler.options.output.hotUpdateChunkFilename, nodeHotUpdateChunkFilename);
    assert.equal(nodeCompiler.options.output.hotUpdateMainFilename, nodeHotUpdateMainFilename);
    assert.match(webCompiler.options.output.hotUpdateChunkFilename, /\.hot-update\.js$/);
    assert.match(webCompiler.options.output.hotUpdateMainFilename, /\.hot-update\.json$/);
    assert.equal(existsSync(join(root, 'node-output', 'node.js')), true);
  } finally {
    if (middleware != null) {
      await close(middleware);
    }

    rmSync(root, { recursive: true, force: true });
  }
});

test('function publicPath is rejected only for Web compilers', async () => {
  const root = mkdtempSync(join(tmpdir(), 'rspack-multi-compiler-public-path-'));
  const { compiler } = createCompiler(root);
  const [nodeCompiler, webCompiler] = compiler.compilers;

  try {
    assert.equal(typeof nodeCompiler.options.output.publicPath, 'function');
    webCompiler.options.output.publicPath = () => '/web/';

    await assert.rejects(server(compiler, { hot: false }), {
      name: 'TypeError',
      message: 'function type public path is not supported'
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
