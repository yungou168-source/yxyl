# 颐享养老 PC 端

<a href="https://zh-hans.react.dev/" target="_blank" rel="noopener" style="display:inline-block;">
	<img src="https://img.shields.io/badge/React-17.0.2-%236CB52D.svg?logo=React" alt="React" />
</a> &nbsp;
<a href="https://ts.nodejs.cn/" target="_blank" rel="noopener" style="display:inline-block;">
	<img src="https://img.shields.io/badge/TypeScript-5.0.4-%236CB52D.svg?logo=TypeScript&logoColor=FFF" alt="TypeScript" />
</a> &nbsp;
<a href="https://yarn.bootcss.com/" target="_blank" rel="noopener" style="display:inline-block;">
	<img src="https://img.shields.io/badge/Yarn-1.22.17-%236CB52D.svg?logo=Yarn&logoColor=FFF" alt="Yarn" />
</a> &nbsp;
<a href="https://nodejs.org/" target="_blank" rel="noopener" style="display:inline-block;">
	<img src="https://img.shields.io/badge/Node-18.17.1-%236CB52D.svg?logo=Node&logoColor=FFF" alt="Node">
</a> &nbsp;
<a href="https://webpack.docschina.org/" target="_blank" rel="noopener" style="display:inline-block;">
	<img src="https://img.shields.io/badge/Webpack-5.88.2-%236CB52D.svg?logo=Webpack" alt="Webpack" />
</a> &nbsp;
<a href="https://www.electronjs.org/zh/" target="_blank" rel="noopener" style="display:inline-block;">
	<img src="https://img.shields.io/badge/Electron-26.0.0-%236CB52D.svg?logo=Electron&logoColor=FFF" alt="Electron" />
</a> &nbsp;
<a href="https://www.electron.build/" target="_blank" rel="noopener" style="display:inline-block;">
	<img src="https://img.shields.io/badge/ElectronBuilder-24.9.1-%236CB52D.svg?logo=ElectronBuilder&logoColor=FFF" alt="ElectronBuilder" />
</a> &nbsp;
<a href="https://semi.design/zh-CN/" target="_blank" rel="noopener" style="display:inline-block;">
	<img src="https://img.shields.io/badge/Semi UI-2.24.2-%236CB52D.svg?logo=SemiUI" alt="SemiUI">
</a> &nbsp;
<a href="https://turbo.build/repo" target="_blank" rel="noopener" style="display:inline-block;">
	<img src="https://img.shields.io/badge/turbo-2.0.9-%236CB52D.svg?logo=Turbo&logoColor=FFF" alt="Turbo" />
</a> &nbsp;
<a href="https://githubim.com/" target="_blank" rel="noopener" style="display:inline-block;">
	<img src="https://img.shields.io/badge/WukongIm-1.2.10-%236CB52D.svg?logo=WukonIm" alt="Wukongim" />
</a> &nbsp;

📚 [在线文档](https://tsdaodao.com/) | 🚀 [演示地址](https://web.botgate.cn/)（账号/密码：15900000002/a1234567）

## 简介

颐享养老 PC 端支持 Web 端、Mac 端、Windows 端、Linux 端，是一款高颜值 IM 即时通讯聊天软件，让企业轻松拥有自己的即时通讯软件。

## Web 版本运行

> [!TIP]
> 本地开发建议 `node v22.12.0`、 `yarn 1.22.19`

1. 安装依赖

```shell
yarn install 或者 yarn bootstrap
```

2. 本地开发调试

```shell
yarn dev
```

3. 编译

```shell
yarn build
```

4. 发布镜像

> [!TIP]
> 修改 api 地址 `packages/tsdaodaoweb/src/index.tsx` 修改 `WKApp.apiClient.config.apiURL = "/api/v1/"`

```shell
make deploy
```

5. 清除缓存

```sh
yarn clean
```

---

## Docker 部署指南

本项目使用 Docker 容器化部署，前端静态资源由 Nginx 提供服务。

### 快速部署

```shell
# 1. 编译前端资源
yarn build

# 2. 复制构建产物到 dist 目录
rm -rf dist && cp -r apps/web/build dist

# 3. 创建 api.html 占位文件（Dockerfile 需要）
# 若不存在则创建:
cat > api.html << 'EOF'
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>API</title>
</head>
<body>
    <h1>API</h1>
</body>
</html>
EOF

# 4. 构建 Docker 镜像
docker build -t yixiang-web:local .

# 5. 运行容器
docker run -d --name tsdd-web -p 8080:80 \
  -e API_URL=http://your-backend-server:8090 \
  --restart always \
  yixiang-web:local
```

### 环境变量

| 变量名 | 必填 | 说明 | 示例 |
|--------|------|------|------|
| `API_URL` | 是 | 后端 API 服务器地址 | `http://tangsengdaodaoserver:8090` |

### Docker 网络说明

- 容器需加入与后端服务相同的 Docker 网络才能通过容器名访问后端
- 示例：后端容器名为 `tangsengdaodaoserver`，则 `API_URL=http://tangsengdaodaoserver:8090`

```shell
# 查看 Docker 网络
docker network ls

# 将容器加入现有网络
docker network connect <network-name> tsdd-web

# 或创建新网络
docker network create tsdd-net
docker run -d --name tsdd-web --network tsdd-net -p 8080:80 \
  -e API_URL=http://backend:8090 \
  yixiang-web:local
```

### Nginx 配置说明

`nginx.conf.template` 中的 `${API_URL}` 会在容器启动时被 `envsubst` 替换为 `API_URL` 环境变量的值，用于代理以下路径：

- `/api.html` → 后端 API
- `/v1/swagger.json` → 后端 API
- `/api/` → 后端 API

### 常见问题

**Q: 容器启动后报 `host not found in upstream`？**
A: 检查 `API_URL` 环境变量是否正确设置，以及后端服务容器是否与前端容器在同一 Docker 网络中。

**Q: 页面显示空白？**
A: 检查浏览器控制台是否有资源加载失败错误，可能是 `API_URL` 配置错误导致接口请求失败。

**Q: 构建时提示 `api.html` not found？**
A: 需要在项目根目录创建 `api.html` 文件（见上方步骤 3）。

**Q: Turbo 缓存导致修改未生效？**
A: 修改代码后执行 `rm -rf .turbo node_modules/.cache apps/web/build` 清除所有缓存后再构建。

## Electron 版本运行

支持打包 Mac、Windows、Linux 操作系统桌面应用。

1. 安装依赖

```shell
yarn install
```

2. 本地开发调试

```shell
yarn dev-ele
```

3. 编译

```shell
yarn build
```

4. Mac APP 打包

> [!TIP]
> 注意先运行`yarn build`编译

```shell
yarn build-ele:mac
```

5. Windows APP 打包

> [!TIP]
> 注意先运行`yarn build`编译

```shell
yarn build-ele:win
```

`注意，此命令需要在apps/web下执行`

5. Linux APP 打包

> [!TIP]
> 注意先运行`yarn build`编译

```shell
yarn build-ele:linux
```
