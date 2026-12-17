const path = require('path');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const { VueLoaderPlugin } = require('vue-loader');

const config = {
    // 配置的entry单入口webpack4默认 ./src/index.js
    // webpack打包输出配置
    output: {
        path: path.join(__dirname, './dist'),
        publicPath: '/', // 必须为 '/'，否则内网穿透会白屏
        filename: 'main.js',
        hashFunction: 'sha256' // 解决 Node 高版本报错
    },
    module: {
        rules: [
            {
                test: /\.vue$/,
                loader: 'vue-loader',
                options: {
                    loaders: {
                        css: [
                            'vue-style-loader',
                            'mini-css-extract-plugin',
                            'css-loader'
                        ]
                    }
                }
            },
            {
                test: /\.css$/,
                // 数组形式的话，编译是从后往前。
                use: [
                    MiniCssExtractPlugin.loader,
                    'css-loader'
                ]
            },
            {
                test: /\.(gif|jpg|png|woff|svg|eot|ttf)\??.*$/,
                // 文件小于1k就以base64形式加载
                loader: 'url-loader?limit=1024'
            }
        ]
    },
    plugins: [
        new MiniCssExtractPlugin('main.css'),
        new VueLoaderPlugin()
    ],
    // 👇 关键配置：针对 webpack-dev-server 3.x 关闭 Host 检查
    devServer: {
        disableHostCheck: true,// 允许任何域名访问
        historyApiFallback: true,
        // 开发模式下接口转发到本地后端（先 PORT=3000 node server.js）
        proxy: {
            '/api': {
                target: 'http://localhost:3000',
                changeOrigin: true
            },
            // 商品图片由后端 /images 提供（商品数据已搬到服务端）
            '/images': {
                target: 'http://localhost:3000',
                changeOrigin: true
            }
        }
    }
};

module.exports = config;