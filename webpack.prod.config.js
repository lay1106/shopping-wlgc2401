const webpack = require('webpack');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const { VueLoaderPlugin } = require('vue-loader');
const merge = require('webpack-merge');
const webpackBaseConfig = require('./webpack.config.js');

webpackBaseConfig.plugins = [];

module.exports = merge(webpackBaseConfig,{
    output:{
        // serve -s dist 是以 dist 为站点根目录，所以必须用 '/'，
        // 否则 js/css/图片会变成 /dist/xxx 而 404
        publicPath:'/',
        filename:'[name].[hash].js'
    },
    plugins:[
        new MiniCssExtractPlugin({
            filename:'[name].[hash].css'
        }),
        new webpack.DefinePlugin({
            'process.env':{
                NODE_ENV:'"production"'
            }
        }),
        new HtmlWebpackPlugin({
            filename:'index.html',
            template:'./index.ejs',
            inject:false
        }),
        new VueLoaderPlugin()
    ]
});