<template>
    <div class="fav-page">
        <div class="fav-head">
            <div>
                <router-link to="/mine" class="fav-back">← 返回个人中心</router-link>
                <h1>我的收藏</h1>
                <p>收藏的好物都在这里，降价或限时特惠会直接显示当前成交价</p>
            </div>
            <div class="fav-head-ops">
                <router-link to="/list" class="fav-btn">去逛逛</router-link>
                <router-link to="/compare" class="fav-btn primary">
                    商品对比（{{ compareIds.length }}）
                </router-link>
            </div>
        </div>

        <!-- 加载骨架屏 -->
        <div class="fav-grid" v-if="!loaded">
            <div class="fav-skeleton" v-for="n in 4" :key="'sk-' + n">
                <div class="sk-block sk-img"></div>
                <div class="sk-line sk-w70"></div>
                <div class="sk-line sk-w40"></div>
            </div>
        </div>

        <template v-else>
            <div class="fav-grid" v-if="list.length">
                <div class="fav-card" v-for="p in list" :key="p.id">
                    <router-link :to="'/product/' + p.id" class="fav-thumb">
                        <img :src="p.image" :alt="p.name" loading="lazy" decoding="async">
                        <span class="fav-promo" v-if="p.promo">限时 -{{ p.promo.discountPercent }}%</span>
                        <span class="fav-soldout" v-if="p.stock <= 0">已售罄</span>
                    </router-link>
                    <button type="button" class="fav-remove" title="取消收藏" @click="removeFavorite(p)">✕</button>
                    <div class="fav-body">
                        <router-link :to="'/product/' + p.id" class="fav-name">{{ p.name }}</router-link>
                        <div class="fav-meta">
                            <span class="fav-shop">{{ p.shopName || p.seller }}</span>
                            <span>{{ p.color }}</span>
                            <span>已售 {{ p.sales }}</span>
                        </div>
                        <div class="fav-price-row">
                            <div class="fav-price">
                                <span>￥</span>{{ money(p.cost) }}
                                <em v-if="p.promo && p.originalCost > p.cost">￥{{ money(p.originalCost) }}</em>
                            </div>
                            <div class="fav-stock" :class="{ low: p.stock > 0 && p.stock <= 5, out: p.stock <= 0 }">
                                库存 {{ p.stock }} 件
                            </div>
                        </div>
                        <div class="fav-actions">
                            <button type="button" class="fav-add"
                                    :class="{ disabled: p.stock <= 0 }"
                                    @click="addCart(p)">{{ p.stock <= 0 ? '已售罄' : '加入购物车' }}</button>
                            <button type="button" class="fav-compare"
                                    :class="{ on: inCompare(p.id) }"
                                    @click="toggleCompare(p)">
                                {{ inCompare(p.id) ? '已加入对比' : '加入对比' }}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
            <div class="fav-empty" v-else>
                <div class="fav-empty-icon">♡</div>
                <h2>还没有收藏商品</h2>
                <p>在商品详情页点击「收藏」，就能把喜欢的好物存到这里</p>
                <router-link to="/list" class="fav-btn primary">去挑点喜欢的</router-link>
            </div>
        </template>

        <div class="fav-toast" v-if="toast">{{ toast }}</div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../api';
    import util from '../util';

    export default {
        name: 'favorites',
        data(){
            return {
                list: [],
                loaded: false,
                acting: 0,
                toast: '',
                timer: null
            };
        },
        computed: {
            compareIds(){
                return this.$store.state.compareIds || [];
            }
        },
        created(){
            if(!this.$store.state.productLoaded){
                this.$store.dispatch('getProductList');
            }
            this.loadFavorites();
        },
        beforeDestroy(){
            if(this.timer) clearTimeout(this.timer);
        },
        methods: {
            money(n){
                return util.money(n);
            },
            showToast(msg){
                this.toast = msg;
                if(this.timer) clearTimeout(this.timer);
                this.timer = setTimeout(() => { this.toast = ''; }, 2000);
            },
            loadFavorites(){
                api('/api/favorites')
                    .then(result => {
                        this.loaded = true;
                        if(handleUnauthorized(result)) return;
                        if(result.ok){
                            this.list = result.data.products || [];
                        }else{
                            this.showToast(result.data.message || '收藏加载失败');
                        }
                    })
                    .catch(() => {
                        this.loaded = true;
                        this.showToast('网络异常，请确认后端服务已启动');
                    });
            },
            inCompare(id){
                return this.compareIds.indexOf(Number(id)) > -1;
            },
            toggleCompare(p){
                if(this.inCompare(p.id)){
                    this.$store.commit('removeCompare', p.id);
                    this.showToast('已移出对比栏');
                    return;
                }
                if(this.compareIds.length >= 4){
                    this.showToast('对比栏最多放 4 件商品，请先到商品对比页移除');
                    return;
                }
                this.$store.commit('toggleCompare', p.id);
                this.showToast('已加入对比栏');
            },
            removeFavorite(p){
                if(this.acting) return;
                this.acting = p.id;
                api('/api/favorites/' + p.id + '/toggle', { method: 'POST' })
                    .then(result => {
                        this.acting = 0;
                        if(handleUnauthorized(result)) return;
                        if(!result.ok){
                            this.showToast(result.data.message || '操作失败');
                            return;
                        }
                        this.list = this.list.filter(it => it.id !== p.id);
                        this.showToast('已取消收藏');
                    })
                    .catch(() => {
                        this.acting = 0;
                        this.showToast('网络异常，请稍后重试');
                    });
            },
            addCart(p){
                if(p.stock <= 0){
                    this.showToast('该商品已售罄');
                    return;
                }
                const cartSeller = this.$store.getters.cartSeller;
                if(cartSeller && p.seller && cartSeller !== p.seller){
                    this.showToast('购物车中已有其他店铺的商品，请先结算或清空后再添加');
                    return;
                }
                const inCart = this.$store.state.cartList.find(it => it.id === p.id);
                if(inCart && inCart.count >= p.stock){
                    this.showToast('库存仅剩 ' + p.stock + ' 件，已达购买上限');
                    return;
                }
                this.$store.commit('addCart', p.id);
                this.showToast('已加入购物车');
            }
        }
    };
</script>

<style scoped>
    .fav-page{
        max-width: 1180px;
        margin: 0 auto;
        padding: 24px 20px 56px;
    }
    .fav-head{
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 18px;
    }
    .fav-back{
        display: inline-block;
        margin-bottom: 8px;
        font-size: 13px;
        color: #8b96a3;
    }
    .fav-back:hover{ color: #2d8cf0; }
    .fav-head h1{
        font-size: 24px;
        font-weight: 700;
        color: #1f2a37;
    }
    .fav-head p{
        margin-top: 6px;
        font-size: 13px;
        color: #8b96a3;
    }
    .fav-head-ops{
        display: flex;
        gap: 10px;
    }
    .fav-btn{
        display: inline-flex;
        align-items: center;
        height: 36px;
        padding: 0 18px;
        font-size: 13px;
        font-weight: 600;
        color: #4a5a6a;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 999px;
        transition: all .16s;
    }
    .fav-btn:hover{
        color: #2d8cf0;
        border-color: #bcdcff;
    }
    .fav-btn.primary{
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0, #4aa3ff);
        border-color: transparent;
        box-shadow: 0 6px 16px rgba(45,140,240,.24);
    }
    .fav-btn.primary:hover{ color: #fff; }
    .fav-grid{
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 16px;
    }
    .fav-card{
        position: relative;
        display: flex;
        flex-direction: column;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
        overflow: hidden;
        transition: transform .18s, box-shadow .18s;
    }
    .fav-card:hover{
        transform: translateY(-3px);
        box-shadow: 0 14px 30px rgba(31,42,55,.1);
    }
    .fav-thumb{
        position: relative;
        display: block;
        width: 100%;
        height: 0;
        padding-bottom: 100%;
        background: #fff;
        border-bottom: 1px solid #f3f5f8;
    }
    .fav-thumb img{
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 18px;
        box-sizing: border-box;
    }
    .fav-promo{
        position: absolute;
        left: 10px;
        top: 10px;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 600;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45, #f5222d);
        border-radius: 999px;
    }
    .fav-soldout{
        position: absolute;
        right: 10px;
        top: 10px;
        padding: 2px 8px;
        font-size: 11px;
        color: #fff;
        background: rgba(31,42,55,.72);
        border-radius: 999px;
    }
    .fav-remove{
        position: absolute;
        right: 10px;
        bottom: 106px;
        z-index: 2;
        width: 26px;
        height: 26px;
        line-height: 24px;
        text-align: center;
        font-size: 12px;
        color: #8b96a3;
        background: rgba(255,255,255,.92);
        border: 1px solid #e5eaf1;
        border-radius: 50%;
        cursor: pointer;
        transition: all .16s;
    }
    .fav-remove:hover{
        color: #fff;
        background: #e4393c;
        border-color: #e4393c;
    }
    .fav-body{
        flex: 1;
        display: flex;
        flex-direction: column;
        padding: 12px 14px 14px;
    }
    .fav-name{
        font-size: 14px;
        font-weight: 500;
        line-height: 20px;
        color: #1f2a37;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        min-height: 40px;
    }
    .fav-name:hover{ color: #2d8cf0; }
    .fav-meta{
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
        margin-top: 6px;
        font-size: 11.5px;
        color: #9aa5b1;
    }
    .fav-shop{
        padding: 1px 6px;
        color: #4a5a6a;
        background: #f3f6fa;
        border-radius: 4px;
    }
    .fav-price-row{
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 6px;
        margin-top: 10px;
    }
    .fav-price{
        font-size: 19px;
        font-weight: 700;
        color: #e4393c;
        line-height: 1.1;
    }
    .fav-price span{
        font-size: 12px;
        font-weight: 600;
    }
    .fav-price em{
        margin-left: 4px;
        font-size: 11.5px;
        font-weight: 400;
        font-style: normal;
        color: #a8b2bd;
        text-decoration: line-through;
    }
    .fav-stock{
        font-size: 11.5px;
        color: #8b96a3;
        white-space: nowrap;
    }
    .fav-stock.low{ color: #d97706; font-weight: 600; }
    .fav-stock.out{ color: #e4393c; font-weight: 600; }
    .fav-actions{
        display: flex;
        gap: 8px;
        margin-top: auto;
        padding-top: 12px;
    }
    .fav-add,
    .fav-compare{
        flex: 1;
        height: 32px;
        font-size: 12.5px;
        font-weight: 600;
        font-family: inherit;
        border-radius: 8px;
        cursor: pointer;
        transition: all .16s;
    }
    .fav-add{
        color: #fff;
        background: linear-gradient(135deg, #ff7a45, #f5622b);
        border: none;
    }
    .fav-add:hover{ filter: brightness(1.04); }
    .fav-add.disabled{
        background: #c3ccd6;
        cursor: not-allowed;
    }
    .fav-compare{
        flex: none;
        padding: 0 12px;
        color: #2d8cf0;
        background: #eff6ff;
        border: 1px solid #d6e8fd;
    }
    .fav-compare.on{
        color: #fff;
        background: #2d8cf0;
        border-color: #2d8cf0;
    }
    .fav-empty{
        padding: 64px 20px;
        text-align: center;
        background: #fff;
        border: 1px dashed #e2e8f0;
        border-radius: 16px;
    }
    .fav-empty-icon{
        font-size: 38px;
        color: #c3ccd6;
        line-height: 1;
    }
    .fav-empty h2{
        margin-top: 12px;
        font-size: 17px;
        color: #1f2a37;
    }
    .fav-empty p{
        margin: 8px 0 18px;
        font-size: 13px;
        color: #8b96a3;
    }
    /* 骨架屏 */
    .fav-skeleton{
        padding: 0 0 16px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
        overflow: hidden;
    }
    .sk-block,
    .sk-line{
        background: linear-gradient(90deg, #eef2f7 25%, #f7f9fc 37%, #eef2f7 63%);
        background-size: 400% 100%;
        animation: fav-shimmer 1.3s ease infinite;
    }
    .sk-img{
        width: 100%;
        height: 0;
        padding-bottom: 100%;
    }
    .sk-line{
        height: 12px;
        margin: 12px 14px 0;
        border-radius: 6px;
    }
    .sk-w70{ width: 62%; }
    .sk-w40{ width: 36%; }
    @keyframes fav-shimmer{
        0%{ background-position: 100% 0; }
        100%{ background-position: -100% 0; }
    }
    .fav-toast{
        position: fixed;
        left: 50%;
        bottom: 92px;
        z-index: 120;
        transform: translateX(-50%);
        max-width: 80vw;
        padding: 10px 22px;
        font-size: 13px;
        color: #fff;
        background: rgba(31,42,55,.88);
        border-radius: 999px;
        box-shadow: 0 10px 26px rgba(31,42,55,.22);
        white-space: nowrap;
    }
    @media (max-width: 1080px){
        .fav-grid{ grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (max-width: 780px){
        .fav-page{ padding: 16px 12px 40px; }
        .fav-grid{ grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
        .fav-head h1{ font-size: 20px; }
    }
    @media (max-width: 420px){
        .fav-grid{ grid-template-columns: 1fr; }
        .fav-remove{ bottom: 106px; }
    }
</style>
