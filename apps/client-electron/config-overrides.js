var path = require('path');
const { override, babelInclude, addWebpackPlugin } = require('customize-cra')
const { BundleAnalyzerPlugin } = require('webpack-bundle-analyzer');
const CopyWebpackPlugin = require('copy-webpack-plugin');

const packagesPath = path.resolve(__dirname, '..', '..', 'packages');

module.exports = {
  webpack: function (config, env) {
    return Object.assign(
      config,
      override(
        process.env.ANALYZER && addWebpackPlugin(new BundleAnalyzerPlugin()),
        // 包含 src/ 和 packages/ 让 babel 转译渲染进程代码
        // src/ 包含渲染进程入口和组件，packages/ 包含共享业务代码包
        babelInclude([path.resolve('src'), packagesPath])
      )(config, env),
      addWebpackPlugin(
        new CopyWebpackPlugin({
          patterns: [
            {
              from: path.resolve(__dirname, '..', 'web', 'public', 'emoji'),
              to: path.resolve(__dirname, 'build', 'emoji'),
              noErrorOnMissing: false,
            },
          ],
        })
      )
    )
  },
};
