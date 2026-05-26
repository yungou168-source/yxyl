var path = require('path');
const { override, babelInclude, addWebpackPlugin } = require('customize-cra')
const { BundleAnalyzerPlugin } = require('webpack-bundle-analyzer');
const CopyWebpackPlugin = require('copy-webpack-plugin');

module.exports = {
  webpack: function (config, env) {
    return Object.assign(
      config,
      override(
        process.env.ANALYZER && addWebpackPlugin(new BundleAnalyzerPlugin()),
        babelInclude([
          path.resolve('src'),
          path.resolve(__dirname, '..', '..', 'packages'),
        ])
      )(config, env),
      // Copy emoji images from web app's public folder to build output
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
