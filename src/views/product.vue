<template>
    <div v-if="product">
        <div class="product">
            <!-- 商品图片、名称、价格 -->
            <div class="product-image">
                <img :src="product.image">
            </div>
            <div class="product-info">
                <h1 class="product-name">{{product.name}}</h1>
                <div class="product-cost">{{product.cost}}</div>
                <div class="product-add-cart" @click="handleAddCart">加入购物车</div>
            </div>
        </div>
        <div class="product-desc">
            <h2>产品介绍</h2>
            <p class="product-desc-text">{{ product.desc }}</p>
            <ul class="product-specs" v-if="product.specs">
                <li v-for="(spec, index) in product.specs" :key="index">{{ spec }}</li>
            </ul>
            <!-- 规格参数表 -->
            <div class="product-params" v-if="product.params">
                <h3 class="product-params-title">规格参数</h3>
                <div class="product-params-table">
                    <table>
                        <tbody>
                            <tr v-for="(row, index) in product.params" :key="index">
                                <th>{{ row.k }}</th>
                                <td>{{ row.v }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
            <img :src="product.imageDetail">
        </div>
    </div>
</template>

<script>
    //导入本地数据
    import product_data from '../product.js';

    export default {
        data(){
            return {
                //获取路由中的参数
                id: parseInt(this.$route.params.id),
                product: null
            }
        },
        methods: {
            getProduct(){
                setTimeout( () => {
                    this.product = product_data.find(item => item.id === this.id);
                }, 500);
            },
            handleAddCart(){
                this.$store.commit('addCart', this.id)
            }
        },
        mounted(){
            //初始化数据
            this.getProduct()
        }
    }
</script>
<!-- scoped属性表示只对当前组件有效，不影响其他组件 -->
<style scoped>
    .product{
        margin: 32px;
        padding: 32px;
        background: #fff;
        border: 1px solid #dddee1;
        border-radius: 10px;
        overflow: hidden;
    }
    .product-image{
        width: 50%;
        height: 550px;
        float: left;
        text-align: center;
    }
    .product-image img{
        height: 100%;
    }
    .product-info{
        width: 50%;
        padding: 150px 0 250px;
        height: 150px;
        float: left;
        text-align: center;
    }
    .product-cost{
        color: #f2352e;
        margin: 8px 0;
    }
    .product-add-cart{
        display: inline-block;
        padding: 8px 64px;
        margin: 8px 0;
        background: #2d8cf0;
        color: #fff;
        border-radius: 4px;
        cursor: pointer;
    }
    .product-desc{
        background: #fff;
        margin: 32px;
        padding: 32px;
        border: 1px solid #dddee1;
        border-radius: 10px;
        text-align: center;
    }
    .product-desc h2{
        font-size: 20px;
        font-weight: 600;
        color: #1f2a37;
    }
    /* 文字简介 */
    .product-desc-text{
        max-width: 760px;
        margin: 18px auto 0;
        font-size: 14px;
        line-height: 2;
        color: #5c6b77;
        text-align: left;
    }
    /* 卖点标签 */
    .product-specs{
        max-width: 760px;
        margin: 22px auto 0;
        padding: 0;
        list-style: none;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
    }
    .product-specs li{
        margin: 6px;
        padding: 7px 14px;
        font-size: 13px;
        color: #2d8cf0;
        background: rgba(45,140,240,.07);
        border: 1px solid rgba(45,140,240,.16);
        border-radius: 20px;
    }
    /* 规格参数表 */
    .product-params{
        max-width: 760px;
        margin: 32px auto 0;
        text-align: left;
    }
    .product-params-title{
        margin-bottom: 12px;
        font-size: 16px;
        font-weight: 600;
        color: #1f2a37;
    }
    .product-params-table{
        border: 1px solid #eceff3;
        border-radius: 8px;
        overflow: hidden;
    }
    .product-params-table table{
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
    }
    .product-params-table th{
        width: 132px;
        padding: 11px 16px;
        font-weight: 400;
        text-align: left;
        white-space: nowrap;
        color: #7a8794;
        background: #f7f9fc;
        border-bottom: 1px solid #eceff3;
        border-right: 1px solid #eceff3;
    }
    .product-params-table td{
        padding: 11px 16px;
        color: #3c4854;
        line-height: 1.7;
        border-bottom: 1px solid #eceff3;
    }
    .product-params-table tr:last-child th,
    .product-params-table tr:last-child td{
        border-bottom: none;
    }
    .product-desc img{
        display: block;
        width: 50%;
        margin: 32px auto;
        padding: 32px;
        border-bottom: 1px solid #dddee1;
    }
</style>