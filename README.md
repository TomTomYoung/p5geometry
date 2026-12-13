# Process Geometry Renderer (PGR)

This repository turns the design document in `specification.md` into a runnable foundation for the PGR runtime. The code defines the Scene data model, evaluation pipeline, and operator scaffolding in dependency-free ES modules so it can run in constrained environments.

## 幾何模様を描く

`python -m http.server 8000` で起動し、ブラウザで http://localhost:8000/ を開きます。ブラウザ版はPGRの評価結果をCanvas 2Dで描きます。外部CDNへの接続は不要です。p5.jsでの描画APIと従来の編集画面は `src/system/renderer.js` と `classic.html` に残しています。従来画面にはp5.jsのCDNが必要です。

4つの作例か「白紙」を選び、円・長方形・線分・正多角形・文字を重ねられます。レイヤーごとに格子や円周を設定し、図形をドラッグして位置を調整します。8秒間の回転と正弦波による変化を指定できます。

編集用JSONは専用のレイヤー形式です。最大40レイヤー、合計2400図形で再生位置も保存します。PNGは現在のフレームを1600×1600で出力します。「16コマ保存」は8秒間を0.5秒刻みで400×400ずつ、左上から横方向に4列×4行に並べて保存します。

`npm test` でエンジンを検査します。PythonのPlaywrightとChromiumを導入後、`python tests/browser.py` でブラウザ操作を検証します。

## Features

- Declarative Scene model with Objects, Relations, Generators, Operators, Assets, and RenderConfig.
- Param evaluation (constant, keyframes, expression) with smooth interpolation.
- Transform utilities for 2D affine matrices and point transformation.
- Geometry evaluation for primitives plus placeholder text handling.
- Relation support for attach, align, follow-path, and repeat constraints.
- Minimal operator runtime: affine transform, rasterize, threshold, erode/dilate, and merge of operator outputs into evaluated objects.
- Generator expansion for instance, grid, and radial distributions before relation solving.

## Usage

Import the `renderScene` function and feed a `Scene` description along with the desired time value:

```js
import { renderScene } from './src/index.js';

const scene = {
  objects: [
    { id: 'p1', kind: 'primitive', geometry: { type: 'rect', width: 100, height: 100 } },
    { id: 'path', kind: 'primitive', geometry: { type: 'polyline', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] } },
  ],
  relations: [
    { id: 'follow', type: 'followPath', targets: { objectId: 'p1', pathId: 'path' }, params: { u: { type: 'constant', value: 0.5 } } },
  ],
};

const result = renderScene(scene, 0);
console.log(result.objects);
```

## Notes on Environment

The project intentionally avoids third-party dependencies. Running TypeScript tooling is optional; code is written in modern JavaScript with JSDoc typing so it can be consumed directly or fed to a bundler.

## Next Steps

- Expand relation support (Repeat, Tile) and generator expansion.
- Improve raster operators to use real drawing backends (p5.js) when available.
- Add persistence helpers to round-trip Scene JSON descriptions.
