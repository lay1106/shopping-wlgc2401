<template>
    <div class="cmp-page">
        <div class="cmp-head">
            <div>
                <router-link to="/list" class="cmp-back">← 继续逛商品</router-link>
                <h1>商品对比</h1>
                <p>最多同时对比 4 件商品，参数、价格、库存与口碑一眼看清</p>
            </div>
            <div class="cmp-head-ops" v-if="columns.length">
                <router-link to="/favorites" class="cmp-btn">我的收藏</router-link>
                <button type="button" class="cmp-btn danger" @click="clearAll">清空对比栏</button>
            </div>
        </div>

        <div class="cmp-loading" v-if="!loaded">对比商品加载中…</div>

        <template v-else>
            <div class="cmp-empty" v-if="!columns.length">
                <div class="cmp-empty-icon">⇄</div>
                <h2>对比栏还是空的</h2>
                <p>在商品列表或商品详情页点击「对比」，把想比较的商品加进来</p>
                <router-link to="/list" class="cmp-btn primary">去挑商品</router-link>
            </div>

            <template v-else>
                <div class="cmp-table-wrap">
                    <table class="cmp-table">
                        <thead>
                            <tr>
                                <th class="cmp-label-col">对比项</th>
                                <th v-for="p in columns" :key="p.id" class="cmp-prod-col">
                                    <div class="cmp-prod-head">
                                        <button type="button" class="cmp-remove" title="移出对比"
                                                @click="remove(p.id)">✕</button>
                                        <router-link :to="'/product/' + p.id" class="cmp-prod-thumb">
                                            <img :src="p.image" :alt="p.name" loading="lazy">
                                        </router-link>
                                        <router-link :to="'/product/' + p.id" class="cmp-prod-name">{{ p.name }}</router-link>
                                        <span class="cmp-prod-shop">{{ p.shopName || p.seller }}</span>
                                    </div>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td class="cmp-label-col">价格</td>
                                <td v-for="p in columns" :key="'price-' + p.id">
                                    <div class="cmp-price" :class="{ best: p.cost === lowestPrice && columns.length > 1 }">
                                        <span>￥</span>{{ money(p.cost) }}
                                    </div>
                                    <div class="cmp-origin" v-if="p.promo && p.originalCost > p.cost">
                                        原价 ￥{{ money(p.originalCost) }} · 限时 -{{ p.promo.discountPercent }}%
                                    </div>
                                    <div class="cmp-origin" v-else-if="p.cost === lowestPrice && columns.length > 1">全场最低价</div>
                                </td>
                            </tr>
                            <tr>
                                <td class="cmp-label-col">库存</td>
                                <td v-for="p in columns" :key="'stock-' + p.id">
                                    <span class="cmp-stock" :class="{ low: p.stock > 0 && p.stock <= 5, out: p.stock <= 0 }">
                                        {{ p.stock > 0 ? '现货 ' + p.stock + ' 件' : '已售罄' }}
                                    </span>
                                </td>
                            </tr>
                            <tr>
                                <td class="cmp-label-col">销量</td>
                                <td v-for="p in columns" :key="'sales-' + p.id">
                                    {{ p.sales }} 件
                                    <span class="cmp-best-tag" v-if="columns.length > 1 && p.sales === highestSales && highestSales > 0">最热销</span>
                                </td>
                            </tr>
                            <tr>
                                <td class="cmp-label-col">评分</td>
                                <td v-for="p in columns" :key="'rating-' + p.id">
                                    <template v-if="p.ratingCount">
                                        <span class="cmp-stars">
                                            <span v-for="n in 5" :key="n" :class="{ on: n <= Math.round(p.ratingAvg) }">★</span>
                                        </span>
                                        {{ p.ratingAvg }} 分（{{ p.ratingCount }} 条）
                                    </template>
                                    <span v-else class="cmp-muted">暂无评价</span>
                                </td>
                            </tr>
                            <tr>
                                <td class="cmp-label-col">品牌</td>
                                <td v-for="p in columns" :key="'brand-' + p.id">{{ p.brand || '—' }}</td>
                            </tr>
                            <tr>
                                <td class="cmp-label-col">颜色</td>
                                <td v-for="p in columns" :key="'color-' + p.id">{{ p.color || '—' }}</td>
                            </tr>
                            <tr>
                                <td class="cmp-label-col">所属店铺</td>
                                <td v-for="p in columns" :key="'shop-' + p.id">{{ p.shopName || p.seller }}</td>
                            </tr>
                            <tr>
                                <td class="cmp-label-col">卖点标签</td>
                                <td v-for="p in columns" :key="'specs-' + p.id">
                                    <div class="cmp-tags" v-if="p.specs && p.specs.length">
                                        <span v-for="(s, i) in p.specs" :key="i">{{ s }}</span>
                                    </div>
                                    <span class="cmp-muted" v-else>—</span>
                                </td>
                            </tr>
                            <tr>
                                <td class="cmp-label-col">规格参数</td>
                                <td v-for="p in columns" :key="'params-' + p.id">
                                    <div class="cmp-params" v-if="p.params && p.params.length">
                                        <div v-for="(row, i) in p.params" :key="i">
                                            <b>{{ row.k }}</b><span>{{ row.v }}</span>
                                        </div>
                                    </div>
                                    <span class="cmp-muted" v-else>—</span>
                                </td>
                            </tr>
                            <tr>
                                <td class="cmp-label-col">操作</td>
                                <td v-for="p in columns" :key="'op-' + p.id">
                                    <button type="button" class="cmp-add"
                                            :class="{ disabled: p.stock <= 0 }"
                                            @click="addCart(p)">{{ p.stock <= 0 ? '已售罄' : '加入购物车' }}</button>
                                    <router-link :to="'/product/' + p.id" class="cmp-detail">查看详情 →</router-link>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <div class="cmp-slots" v-if="columns.length < 4">
                    还可以再对比 {{ 4 - columns.length }} 件商品，<router-link to="/list">去商品列表继续挑选 →</router-link>
                </div>
            </template>
        </template>

        <div class="cmp-toast" v-if="toast">{{ toast }}</div>
    </div>
</template>

<script>
    import { handleUnauthorized } from '../api';
    import util from '../util';

    export default {
        name: 'compare',
        data(){
            return {
                loaded: false,
                toast: '',
                timer: null
            };
        },
        computed: {
            compareIds(){
                return this.$store.state.compareIds || [];
            },
            columns(){
                const dict = {};
                (this.$store.state.productList || []).forEach(p => { dict[p.id] = p; });
                return this.compareIds.map(id => dict[id]).filter(Boolean);
            },
            lowestPrice(){
                if(!this.columns.length) return 0;
                return Math.min.apply(null, this.columns.map(p => Number(p.cost) || 0));
            },
            highestSales(){
                if(!this.columns.length) return 0;
                return Math.max.apply(null, this.columns.map(p => Number(p.sales) || 0));
            }
        },
        created(){
            const ready = this.$store.state.productLoaded
                ? Promise.resolve()
                : this.$store.dispatch('getProductList');
            ready.then(() => { this.loaded = true; });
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
            remove(id){
                this.$store.commit('removeCompare', id);
                this.showToast('已移出对比栏');
            },
            clearAll(){
                this.$store.commit('clearCompare');
                this.showToast('对比栏已清空');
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
    .cmp-page{
        max-width: 1180px;
        margin: 0 auto;
        padding: 24px 20px 56px;
    }
    .cmp-head{
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 18px;
    }
    .cmp-back{
        display: inline-block;
        margin-bottom: 8px;
        font-size: 13px;
        color: #8b96a3;
    }
    .cmp-back:hover{ color: #2d8cf0; }
    .cmp-head h1{
        font-size: 24px;
        font-weight: 700;
        color: #1f2a37;
    }
    .cmp-head p{
        margin-top: 6px;
        font-size: 13px;
        color: #8b96a3;
    }
    .cmp-head-ops{
        display: flex;
        gap: 10px;
    }
    .cmp-btn{
        display: inline-flex;
        align-items: center;
        height: 36px;
        padding: 0 18px;
        font-size: 13px;
        font-weight: 600;
        font-family: inherit;
        color: #4a5a6a;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 999px;
        cursor: pointer;
        transition: all .16s;
    }
    .cmp-btn:hover{
        color: #2d8cf0;
        border-color: #bcdcff;
    }
    .cmp-btn.primary{
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0, #4aa3ff);
        border-color: transparent;
        box-shadow: 0 6px 16px rgba(45,140,240,.24);
    }
    .cmp-btn.primary:hover{ color: #fff; }
    .cmp-btn.danger{
        color: #e4393c;
        border-color: #ffd6d4;
        background: #fff7f7;
    }
    .cmp-btn.danger:hover{
        color: #fff;
        background: #e4393c;
        border-color: #e4393c;
    }
    .cmp-loading{
        padding: 70px 0;
        text-align: center;
        font-size: 13px;
        color: #8b96a3;
    }
    .cmp-empty{
        padding: 64px 20px;
        text-align: center;
        background: #fff;
        border: 1px dashed #e2e8f0;
        border-radius: 16px;
    }
    .cmp-empty-icon{
        font-size: 36px;
        color: #c3ccd6;
        line-height: 1;
    }
    .cmp-empty h2{
        margin-top: 12px;
        font-size: 17px;
        color: #1f2a37;
    }
    .cmp-empty p{
        margin: 8px 0 18px;
        font-size: 13px;
        color: #8b96a3;
    }
    .cmp-table-wrap{
        overflow-x: auto;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
        box-shadow: 0 4px 18px rgba(31,42,55,.04);
    }
    .cmp-table{
        width: 100%;
        min-width: 620px;
        border-collapse: collapse;
        table-layout: fixed;
        font-size: 13px;
    }
    .cmp-table th,
    .cmp-table td{
        padding: 14px 16px;
        text-align: left;
        vertical-align: top;
        border-bottom: 1px solid #f1f4f8;
        color: #3c4854;
        word-break: break-word;
    }
    .cmp-table tbody tr:last-child td{
        border-bottom: none;
    }
    .cmp-label-col{
        width: 104px;
        font-size: 12.5px;
        color: #8b96a3 !important;
        background: #fafbfd;
        border-right: 1px solid #f1f4f8;
    }
    .cmp-prod-col{
        vertical-align: top;
    }
    .cmp-prod-head{
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .cmp-remove{
        position: absolute;
        right: 0;
        top: 0;
        z-index: 2;
        width: 24px;
        height: 24px;
        line-height: 22px;
        padding: 0;
        font-size: 11px;
        color: #8b96a3;
        background: #fff;
        border: 1px solid #e5eaf1;
        border-radius: 50%;
        cursor: pointer;
        transition: all .16s;
    }
    .cmp-remove:hover{
        color: #fff;
        background: #e4393c;
        border-color: #e4393c;
    }
    .cmp-prod-thumb{
        display: block;
        width: 100%;
        max-width: 148px;
        height: 0;
        padding-bottom: 0;
        aspect-ratio: 1 / 1;
        background: #fff;
        border: 1px solid #f0f3f7;
        border-radius: 12px;
        overflow: hidden;
    }
    .cmp-prod-thumb img{
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 12px;
        box-sizing: border-box;
    }
    .cmp-prod-name{
        font-size: 13.5px;
        font-weight: 600;
        line-height: 1.5;
        color: #1f2a37;
    }
    .cmp-prod-name:hover{ color: #2d8cf0; }
    .cmp-prod-shop{
        display: inline-block;
        align-self: flex-start;
        padding: 2px 8px;
        font-size: 11.5px;
        color: #4a5a6a;
        background: #f3f6fa;
        border-radius: 999px;
    }
    .cmp-price{
        font-size: 22px;
        font-weight: 700;
        line-height: 1.1;
        color: #e4393c;
    }
    .cmp-price span{
        font-size: 13px;
        font-weight: 600;
    }
    .cmp-price.best{
        display: inline-block;
        padding: 2px 8px 3px;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45, #f5222d);
        border-radius: 8px;
    }
    .cmp-origin{
        margin-top: 5px;
        font-size: 11.5px;
        color: #e85510;
    }
    .cmp-stock{
        display: inline-block;
        padding: 3px 10px;
        font-size: 12px;
        font-weight: 600;
        color: #0f8a4d;
        background: #eaf7f0;
        border: 1px solid #c9ecda;
        border-radius: 999px;
    }
    .cmp-stock.low{
        color: #c2410c;
        background: #fff3e6;
        border-color: #ffd9b8;
    }
    .cmp-stock.out{
        color: #d92d20;
        background: #fef3f2;
        border-color: #fde2df;
    }
    .cmp-best-tag{
        margin-left: 6px;
        padding: 1px 6px;
        font-size: 11px;
        color: #e85510;
        background: #fff2e6;
        border-radius: 4px;
    }
    .cmp-stars span{
        color: #e2e7ee;
        font-size: 13px;
    }
    .cmp-stars span.on{ color: #f59e0b; }
    .cmp-muted{ color: #a8b2bd; }
    .cmp-tags{
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }
    .cmp-tags span{
        padding: 3px 8px;
        font-size: 12px;
        color: #2d8cf0;
        background: #f1f7ff;
        border: 1px solid #dbeafe;
        border-radius: 6px;
    }
    .cmp-params div{
        display: flex;
        gap: 8px;
        padding: 3px 0;
        font-size: 12.5px;
        line-height: 1.6;
    }
    .cmp-params b{
        flex: none;
        width: 64px;
        font-weight: 400;
        color: #8b96a3;
    }
    .cmp-add{
        display: block;
        width: 100%;
        height: 36px;
        font-size: 13px;
        font-weight: 600;
        font-family: inherit;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45, #f5622b);
        border: none;
        border-radius: 9px;
        cursor: pointer;
        box-shadow: 0 6px 14px rgba(245,98,43,.22);
        transition: filter .16s;
    }
    .cmp-add:hover{ filter: brightness(1.04); }
    .cmp-add.disabled{
        background: #c3ccd6;
        box-shadow: none;
        cursor: not-allowed;
    }
    .cmp-detail{
        display: block;
        margin-top: 8px;
        font-size: 12.5px;
        color: #2d8cf0;
        text-align: center;
    }
    .cmp-slots{
        margin-top: 14px;
        padding: 12px 18px;
        font-size: 13px;
        color: #7a8794;
        background: #fff;
        border: 1px dashed #e2e8f0;
        border-radius: 12px;
    }
    .cmp-slots a{ color: #2d8cf0; }
    .cmp-toast{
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
    @media (max-width: 780px){
        .cmp-page{ padding: 16px 12px 40px; }
        .cmp-head h1{ font-size: 20px; }
        .cmp-table th,
        .cmp-table td{ padding: 12px; }
        .cmp-label-col{ width: 78px; }
    }
</style>
