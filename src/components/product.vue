<template>
    <div class="product">
        <router-link :to="'/product/' + info.id"
                     class="product-main">
            <!-- 图片区：固定 1:1 比例，商品图统一居中留白 -->
            <div class="product-thumb">
                <img :src="info.image" :alt="info.name" loading="lazy" decoding="async">
                <span class="product-shop" v-if="info.shopName">{{ info.shopName }}</span>
                <span class="product-soldout" v-if="info.stock <= 0">已售罄</span>
                <span class="product-policy" v-if="info.returnPolicy === 'seven_days' && info.stock > 0">7天无理由</span>
                <span class="product-promo" v-if="info.promo">限时 -{{ info.promo.discountPercent }}%</span>
                <span class="product-compare" :class="{ on: inCompare }"
                      @click.prevent.stop="toggleCompare">{{ inCompare ? '已对比' : '对比' }}</span>
            </div>

            <!-- 文字区：名称、颜色/销量、评分、价格与按钮 -->
            <div class="product-body">
                <h4 class="product-name" :title="info.name" v-html="highlightedName"></h4>

                <div class="product-meta">
                    <span class="product-color-dot"
                          :style="{ background: colorMap[info.color] || '#e9eaec' }"></span>
                    <span class="product-color-text">{{ info.color }}</span>
                    <span class="product-meta-dot">·</span>
                    <span>已售 {{ info.sales }}</span>
                </div>

                <div class="product-rating">
                    <span class="stars">
                        <span v-for="n in 5" :key="n" :class="{ on: n <= Math.round(info.ratingAvg || 0) }">★</span>
                    </span>
                    <span class="product-rating-text" v-if="info.ratingCount">
                        {{ info.ratingAvg }}（{{ info.ratingCount }}）
                    </span>
                    <span class="product-rating-text" v-else>暂无评价</span>
                </div>

                <div class="product-foot">
                    <div class="product-price-box">
                        <div class="product-cost">
                            <span class="product-yen">￥</span>{{ formatMoney(info.cost) }}
                            <em class="product-origin"
                                v-if="info.promo && info.originalCost > info.cost">￥{{ formatMoney(info.originalCost) }}</em>
                        </div>
                        <div class="product-stock"
                             :class="{ empty: info.stock <= 0, low: info.stock > 0 && info.stock <= 5 }">
                            库存 {{ info.stock }} 件{{ info.stock > 0 && info.stock <= 5 ? ' · 仅剩不多' : '' }}
                        </div>
                    </div>
                    <!-- 阻止冒泡，否则点击按钮的同时也会触发a标签进入详情页 -->
                    <div class="product-add-cart"
                         :class="{ disabled: info.stock <= 0 }"
                         @click.prevent="handleAddCart">{{ info.stock <= 0 ? '已售罄' : '加入购物车' }}</div>
                </div>
            </div>
        </router-link>
    </div>
</template>

<script>
    export default {
        props: {
            info: Object,
            // 搜索结果高亮关键词（首页推荐等场景不传）
            keyword: {
                type: String,
                default: ''
            }
        },
        computed: {
            // 是否已在对比栏
            inCompare(){
                const ids = this.$store.state.compareIds || [];
                return ids.indexOf(Number(this.info.id)) > -1;
            },
            // 商品名中的关键词高亮（先转义再拼接，避免 XSS）
            highlightedName(){
                const raw = String(this.info.name || '');
                const kw = String(this.keyword || '').trim();
                if(!kw) return this.escapeHtml(raw);
                const lower = raw.toLowerCase();
                const kl = kw.toLowerCase();
                const markStart = '<mark style="background:#fff3c4;color:#d4380d;border-radius:2px;padding:0 2px;">';
                let out = '';
                let from = 0;
                while(true){
                    const idx = lower.indexOf(kl, from);
                    if(idx < 0){
                        out += this.escapeHtml(raw.slice(from));
                        break;
                    }
                    out += this.escapeHtml(raw.slice(from, idx))
                        + markStart + this.escapeHtml(raw.slice(idx, idx + kw.length)) + '</mark>';
                    from = idx + kw.length;
                }
                return out;
            }
        },
        data () {
            return {
                colorMap: {
                    '白色': '#ffffff',
                    '黑色': '#222222',
                    '灰色': '#9aa0a6',
                    '银色': '#c0c4cc',
                    '金色': '#dac272',
                    '蓝色': '#4a7fe0',
                    '红色': '#f2352e'
                }
            }
        },
        methods: {
            formatMoney(n){
                const v = Math.round((Number(n) || 0) * 100) / 100;
                return Number.isInteger(v) ? String(v) : v.toFixed(2);
            },
            toggleCompare(){
                if(this.inCompare){
                    this.$store.commit('removeCompare', this.info.id);
                    return;
                }
                const count = (this.$store.state.compareIds || []).length;
                if(count >= 4){
                    window.alert('对比栏最多放 4 件商品，请先到商品对比页移除后再添加');
                    return;
                }
                this.$store.commit('toggleCompare', this.info.id);
            },
            escapeHtml(text){
                return String(text || '')
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;');
            },
            handleAddCart(){
                if (this.info.stock <= 0) return;
                // 购物车只能放同一家店铺的商品，跨店时提示先结算或清空
                const cartSeller = this.$store.getters.cartSeller;
                if (cartSeller && this.info.seller && cartSeller !== this.info.seller) {
                    window.alert('购物车中已有其他店铺的商品，请先结算或清空购物车后再添加');
                    return;
                }
                this.$store.commit('addCart', this.info.id);
            }
        }
    }
</script>
<!-- scoped属性表示只对当前组件有效，不影响其他组件 -->
<style scoped>
    .product{
        height: 100%;
    }
    .product-main{
        display: flex;
        flex-direction: column;
        height: 100%;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
        overflow: hidden;
        transition: transform .2s, box-shadow .2s, border-color .2s;
    }
    .product-main:hover{
        transform: translateY(-4px);
        border-color: #dbe6f5;
        box-shadow: 0 14px 30px rgba(31, 74, 140, .12);
    }
    /* 图片区 */
    .product-thumb{
        position: relative;
        width: 100%;
        height: 0;
        padding-bottom: 100%;
        background: #fff;
        border-bottom: 1px solid #f3f5f8;
    }
    .product-thumb img{
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 18px;
        box-sizing: border-box;
        transition: transform .3s;
    }
    .product-main:hover .product-thumb img{
        transform: scale(1.04);
    }
    .product-shop{
        position: absolute;
        left: 10px;
        top: 10px;
        max-width: 62%;
        padding: 3px 9px;
        font-size: 11px;
        line-height: 16px;
        color: #4a5a6a;
        background: rgba(255,255,255,.88);
        border: 1px solid #e8eef5;
        border-radius: 999px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        backdrop-filter: blur(4px);
    }
    .product-soldout{
        position: absolute;
        right: 10px;
        top: 10px;
        padding: 3px 9px;
        font-size: 11px;
        line-height: 16px;
        color: #fff;
        background: rgba(31,42,55,.72);
        border-radius: 999px;
    }
    .product-policy{
        position: absolute;
        right: 10px;
        top: 10px;
        padding: 2px 8px;
        font-size: 10.5px;
        line-height: 16px;
        color: #0f8a4d;
        background: rgba(240,251,245,.95);
        border: 1px solid #c5ecd8;
        border-radius: 999px;
        backdrop-filter: blur(4px);
    }
    .product-promo{
        position: absolute;
        left: 10px;
        bottom: 10px;
        padding: 2px 8px;
        font-size: 11px;
        line-height: 16px;
        font-weight: 700;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45, #f5222d);
        border-radius: 999px;
        box-shadow: 0 4px 10px rgba(245,34,45,.22);
    }
    .product-compare{
        position: absolute;
        right: 10px;
        bottom: 10px;
        padding: 2px 9px;
        font-size: 11px;
        line-height: 16px;
        color: #5c6b77;
        background: rgba(255,255,255,.9);
        border: 1px solid #e2e8f0;
        border-radius: 999px;
        cursor: pointer;
        user-select: none;
        transition: all .16s;
        backdrop-filter: blur(4px);
    }
    .product-compare:hover{
        color: #2d8cf0;
        border-color: #bcdcff;
    }
    .product-compare.on{
        color: #fff;
        background: #2d8cf0;
        border-color: #2d8cf0;
    }
    /* 文字区 */
    .product-body{
        flex: 1;
        display: flex;
        flex-direction: column;
        padding: 12px 14px 14px;
    }
    .product-name{
        height: 40px;
        font-size: 14px;
        font-weight: 500;
        line-height: 20px;
        color: #1f2a37;
        overflow: hidden;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        word-break: break-all;
        transition: color .18s;
    }
    .product-main:hover .product-name{
        color: #2d8cf0;
    }
    .product-meta{
        display: flex;
        align-items: center;
        margin-top: 7px;
        font-size: 12px;
        color: #8b96a3;
    }
    .product-color-dot{
        flex: none;
        width: 10px;
        height: 10px;
        margin-right: 5px;
        border: 1px solid #d9dee6;
        border-radius: 50%;
    }
    .product-color-text{
        margin-right: 4px;
    }
    .product-meta-dot{
        margin-right: 4px;
        color: #c3ccd6;
    }
    .product-rating{
        display: flex;
        align-items: center;
        gap: 5px;
        margin-top: 7px;
    }
    .stars span{
        color: #e2e7ee;
        font-size: 12px;
        line-height: 1;
    }
    .stars span.on{
        color: #f59e0b;
    }
    .product-rating-text{
        font-size: 12px;
        color: #9aa5b1;
    }
    /* 底部价格 + 按钮 */
    .product-foot{
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 8px;
        margin-top: auto;
        padding-top: 10px;
    }
    .product-cost{
        font-size: 20px;
        font-weight: 700;
        line-height: 1.1;
        color: #e4393c;
        letter-spacing: -.3px;
    }
    .product-yen{
        margin-right: 1px;
        font-size: 13px;
        font-weight: 600;
    }
    .product-origin{
        margin-left: 3px;
        font-size: 11.5px;
        font-weight: 400;
        font-style: normal;
        color: #a8b2bd;
        text-decoration: line-through;
        letter-spacing: 0;
    }
    .product-stock{
        margin-top: 4px;
        font-size: 11px;
        color: #a8b2bd;
    }
    .product-stock.empty{
        color: #e4393c;
    }
    .product-stock.low{
        color: #d97706;
        font-weight: 600;
    }
    .product-add-cart{
        flex: none;
        padding: 7px 12px;
        font-size: 12px;
        line-height: 16px;
        color: #2d8cf0;
        background: #eff6ff;
        border: 1px solid #d6e8fd;
        border-radius: 8px;
        cursor: pointer;
        white-space: nowrap;
        transition: all .18s;
    }
    .product-add-cart:hover{
        color: #fff;
        background: #2d8cf0;
        border-color: #2d8cf0;
    }
    .product-add-cart.disabled{
        color: #9aa5b1;
        background: #f2f4f7;
        border-color: #e6e9ef;
        cursor: not-allowed;
    }
</style>
