# 雨上がり · Fuji After Rain

一间虚构的日本便利店，一场刚停的雨。用 Three.js 在浏览器里查看富士山下的街景，或沿预设镜头穿过玻璃门，渲染一段 20 秒的竖屏短片。

[在小红书观看 20 秒竖屏成片《GPT 6.3 Astra 搓视频》](https://xhslink.com/o/1ybMixo2N4A)

![富士山下的便利店与湿润的街道](still/0.webp)

## 把这套方法用到别的项目

[SKILL.md](SKILL.md) 是独立的制作指南，可以直接阅读，也可以复制到支持该格式的智能体的 `threejs-scene-to-short/` 目录。换场景时，先指定主体、镜头靠近后要看到的细节和目标画幅。

[Three.js](https://threejs.org/) 是 JavaScript 3D 库，适合在网页里用代码控制场景、材质和交互。[Blender](https://www.blender.org/features/) 是三维创作软件，提供建模、动画和渲染工具。两者可以配合，例如用 Blender 制作带活动部件的车辆，导出 GLB，再用 Three.js 加载。本项目的车辆和建筑直接由代码生成，没有用到 Blender。

## 打开场景

下载并解压仓库，在项目根目录用 Node.js 20 或更新版本运行以下命令。

```sh
node build.mjs
```

用浏览器打开生成的 `dist/index.html`。文件内嵌引擎、贴图和静帧，可以离线使用。网页构建无需安装 npm 依赖。

- 拖动改变观察角度，滚轮或双指缩放。
- 数字键 1 至 4 切换全景、倒影、店前和店内，再次选择当前机位可复位。
- H 键或轻点画面可隐藏工具栏。右下角的信息按钮显示实际运行模式。

WebGL 2 配合浮点颜色缓冲区可启用 HDR 渲染。浮点支持不足时使用低动态范围缓冲区，无法启用 WebGL 2 时显示四个可缩放的预渲染视图。

## 可选的竖屏渲染

`video/` 提供相机路径和离屏渲染脚本。需要 Node.js、Bash、FFmpeg（含 libx264）、支持离屏 OpenGL ES 3 的环境，以及能显示日文的字体。原生依赖可能需要本地编译。已在 Linux x64 下测试关键帧。

```sh
npm install --prefix video
bash video/render.sh
```

默认生成 1080 × 1920、24 fps 的 `fuji-silent.mp4`。如需较快的预览，可运行 `bash video/render.sh 540 960 preview.mp4`。输出为纯画面，片头字幕和配乐可在剪辑时另加。脚本不会覆盖同名文件。

### 20 秒镜头表

| 时间 | 画面 | 帧号（含首尾） |
| --- | --- | --- |
| 0–5 秒 | 远景推向店面 | 0–119 |
| 5–7.5 秒 | 相机从离地 46 厘米处看车灯倒影 | 120–179 |
| 7.5–10 秒 | 靠近自动售货机 | 180–239 |
| 10–15 秒 | 自动门打开，镜头进店 | 240–359 |
| 15–20 秒 | 切回街对面，拉远收尾 | 360–479 |

改运镜从 [video/path.mjs](video/path.mjs) 开始。数组前 3 项是机位，接着 3 项是注视点，最后是垂直视场角（度）。进店段单独使用连续曲线。渲染器按帧号推进动画，通过 Node.js 和离屏 OpenGL ES 读取像素，交给 FFmpeg 翻转画面并编码为 H.264。修改帧率或时长时，同步检查路径、渲染帧范围和编码参数。

## 场景结构

| 路径 | 用途 |
| --- | --- |
| `scene.js` | 建模、材质、间接光、反射、相机和后期处理 |
| `controls.js` | 触摸、键盘、镜头切换和分辨率调节 |
| `page.html`、`build.mjs` | 网页模板和单文件构建 |
| `art/`、`still/` | 场景贴图和兼容模式预览图 |
| `engine.js`、`vendor.mjs` | Three.js r180 与附加组件的打包文件及入口 |
| `video/path.mjs` | 镜头起止位置、运镜曲线和进店路线 |
| `video/render.mjs` | 将 WebGL 帧按 RGBA 像素顺序输出到标准输出 |

### 光照和反射

场景以米为单位，店面朝向正 Z。山和天空采用球面贴图，店铺、车辆和路边设施使用三维几何。货架上的商品采用贴图和几何组合。

启动时，`bake()` 将天花板、门头和地面近似为漫反射面片，计算三次能量传递并写入三维纹理。该近似没有逐物体求解遮挡，修改光源后需要重新载入页面。HDR 立方体探针提供环境反射。湿路面使用镜像相机、多尺度噪声和方向性模糊，区分积水、潮湿柏油和磨损的标线。

### License

Original project code is released under the [MIT License](LICENSE). Three.js and its bundled addons retain their [upstream MIT notice](THREE-LICENSE.txt). The included scene textures are AI-generated and the stills are renders of the scene. Any marks visible on product packaging belong to their respective owners.
