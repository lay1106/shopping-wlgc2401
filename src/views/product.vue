<template>
    <div class="detail-page">
        <div class="product-loading" v-if="loading">
            <div class="loading-spinner"></div>
            商品加载中…
        </div>
        <div class="product-missing" v-else-if="!product">
            <div class="missing-icon">📦</div>
            <p>商品不存在或已下架</p>
            <router-link to="/list" class="product-missing-link">返回商品列表</router-link>
        </div>

        <template v-else>
            <!-- 面包屑 -->
            <div class="detail-crumb">
                <router-link to="/home">首页</router-link>
                <span class="crumb-sep">/</span>
                <template v-if="product.categoryName">
                    <router-link :to="{ path: '/list', query: { category: String(product.parentCategoryId || product.categoryId) } }">
                        {{ product.parentCategoryName || product.categoryName }}
                    </router-link>
                    <span class="crumb-sep">/</span>
                    <template v-if="product.parentCategoryId && product.categoryName">
                        <router-link :to="{ path: '/list', query: { category: String(product.categoryId) } }">
                            {{ product.categoryName }}
                        </router-link>
                        <span class="crumb-sep">/</span>
                    </template>
                </template>
                <template v-if="product.shopName">
                    <span class="crumb-shop">{{ product.shopName }}</span>
                    <span class="crumb-sep">/</span>
                </template>
                <span class="crumb-now">{{ product.name }}</span>
            </div>

            <!-- 商品主区：左图右信息 -->
            <div class="detail-hero">
                <div class="detail-gallery">
                    <div class="detail-img">
                        <img :src="currentImage" :alt="product.name">
                        <button v-if="galleryImages.length > 1" type="button" class="detail-nav prev"
                                aria-label="上一张" @click="prevImage">‹</button>
                        <button v-if="galleryImages.length > 1" type="button" class="detail-nav next"
                                aria-label="下一张" @click="nextImage">›</button>
                        <span class="detail-soldout" v-if="product.stock <= 0">已售罄</span>
                        <span class="detail-promo-flag" v-if="product.promo">限时 -{{ product.promo.discountPercent }}%</span>
                        <span class="detail-img-count" v-if="galleryImages.length > 1">{{ activeIndex + 1 }} / {{ galleryImages.length }}</span>
                    </div>
                    <!-- 多图缩略图切换（主图 / 详情图 / 买家晒图） -->
                    <div class="detail-thumbs" v-if="galleryImages.length > 1">
                        <button type="button" class="detail-thumb"
                                v-for="(img, i) in galleryImages" :key="i"
                                :class="{ on: i === activeIndex }"
                                @click="selectImage(i)">
                            <img :src="img" :alt="product.name + ' 图 ' + (i + 1)" loading="lazy">
                        </button>
                    </div>
                </div>
                <div class="detail-info">
                    <div class="detail-shop-row">
                        <span class="detail-shop">
                            <img v-if="product.shopLogo" :src="product.shopLogo" class="detail-shop-logo" alt="">
                            店铺 <b>{{ product.shopName || product.seller }}</b>
                        </span>
                        <span class="detail-badge" :class="{ off: product.stock <= 0 }">
                            {{ product.stock > 0 ? '现货在售' : '暂时售罄' }}
                        </span>
                        <span class="detail-policy-pill"
                              :class="product.returnPolicy === 'seven_days' ? 'seven' : 'review'">
                            {{ product.returnPolicy === 'seven_days' ? '✓ 7 天无理由退货' : '退货需商家同意' }}
                        </span>
                    </div>

                    <div class="detail-shop-intro" v-if="product.shopIntro">
                        🏬 {{ product.shopIntro }}
                    </div>

                    <div class="detail-promo-bar" v-if="product.promo">
                        <span class="detail-promo-tag">⚡ {{ product.promo.title }}</span>
                        <span class="detail-promo-text">
                            限时立减 {{ product.promo.discountPercent }}%，下单自动按特惠价结算
                        </span>
                        <span class="detail-promo-time" v-if="promoRemainText">距结束 {{ promoRemainText }}</span>
                    </div>

                    <h1 class="detail-name">{{ product.name }}</h1>

                    <div class="detail-rating">
                        <template v-if="reviewCount">
                            <span class="stars">
                                <span v-for="n in 5" :key="n" :class="{ on: n <= Math.round(reviewAvg) }">★</span>
                            </span>
                            <b>{{ reviewAvg }}</b> 分
                            <span class="detail-rating-sep">·</span>
                            {{ reviewCount }} 条评价
                        </template>
                        <template v-else>
                            <span class="stars">
                                <span v-for="n in 5" :key="n">★</span>
                            </span>
                            暂无评价
                        </template>
                    </div>

                    <div class="detail-price-row">
                        <div class="detail-price">
                            <span class="detail-yen">￥</span>{{ money(product.cost) }}
                            <em class="detail-origin"
                                v-if="product.promo && product.originalCost > product.cost">￥{{ money(product.originalCost) }}</em>
                        </div>
                        <div class="detail-stats">
                            库存 <b class="detail-stock-num" :class="{ low: product.stock <= 5 }">{{ product.stock }}</b> 件 <i>·</i> 已售 {{ product.sales }} 件 <i>·</i> 颜色 {{ product.color }}
                        </div>
                    </div>
                    <div class="detail-stock-live" v-if="stockUpdatedText">
                        库存实时同步，每 {{ stockRefreshLabel }}更新一次（上次 {{ stockUpdatedText }}）
                    </div>

                    <div class="detail-tags" v-if="product.specs && product.specs.length">
                        <span class="detail-tag" v-for="(spec, index) in product.specs" :key="index">{{ spec }}</span>
                    </div>

                    <div class="detail-buy">
                        <div class="detail-add"
                             :class="{ disabled: product.stock <= 0 }"
                             @click="handleAddCart">{{ product.stock <= 0 ? '已售罄' : '加入购物车' }}</div>
                        <button type="button" class="detail-consult-btn" @click="openChat">
                            <span>💬</span> 咨询卖家
                        </button>
                        <router-link to="/cart" class="detail-go-cart">去购物车结算</router-link>
                    </div>
                    <div class="detail-extra">
                        <button type="button" class="detail-extra-btn fav"
                                :class="{ on: favorited }"
                                :disabled="favLoading"
                                @click="toggleFavorite">
                            <span class="detail-extra-icon">{{ favorited ? '♥' : '♡' }}</span>
                            {{ favorited ? '已收藏' : '收藏商品' }}
                        </button>
                        <button type="button" class="detail-extra-btn cmp"
                                :class="{ on: inCompare }"
                                @click="toggleCompare">
                            <span class="detail-extra-icon">⇄</span>
                            {{ inCompare ? '已加入对比' : '加入对比' }}
                        </button>
                        <router-link to="/compare" class="detail-extra-link" v-if="compareCount">
                            对比栏已有 {{ compareCount }} 件，去看看 →
                        </router-link>
                    </div>
                    <div class="detail-tip" v-if="tip">{{ tip }}</div>

                    <div class="detail-services">
                        <span>正品保障</span>
                        <span>{{ product.returnPolicy === 'seven_days' ? '7 天无理由退货 · 极速退款' : '退货需商家同意' }}</span>
                        <span>下单后快速送达</span>
                    </div>
                    <div class="detail-policy-note"
                         :class="product.returnPolicy === 'seven_days' ? 'seven' : 'review'">
                        <div class="detail-policy-head">
                            <b>{{ product.returnPolicy === 'seven_days' ? '七天无理由退货' : '退货需商家同意' }}</b>
                            <button type="button" class="detail-policy-ask" @click="openChat">购买前问卖家 →</button>
                        </div>
                        <p v-if="product.returnPolicy === 'seven_days'">
                            签收后 7 天内可直接在订单页申请退货，系统自动通过并极速退款（活动优惠券不返还）；对商品有疑问可先咨询卖家确认。
                        </p>
                        <p v-else>
                            该商品退货需与商家协商确认：在订单页提交退货申请后由商家审核，通过后按原支付方式退款（活动优惠券不返还）；购买前可先向卖家咨询。
                        </p>
                    </div>
                </div>
            </div>

            <!-- 产品介绍 + 规格参数 -->
            <div class="detail-card">
                <h2 class="detail-card-title">产品介绍</h2>
                <p class="detail-desc">{{ product.desc }}</p>

                <!-- 富文本详情（卖家后台可编辑，后端已过滤脚本等危险标签） -->
                <div class="detail-rich" v-if="product.detailHtml" v-html="product.detailHtml"></div>

                <div class="detail-params" v-if="product.params && product.params.length">
                    <h3 class="detail-params-title">规格参数</h3>
                    <div class="detail-params-table">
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

                <img class="detail-detail-img" :src="product.imageDetail"
                     v-if="!product.detailHtml && product.imageDetail && product.imageDetail !== product.image">
            </div>

            <!-- 用户评价 -->
            <div class="detail-card product-reviews">
                <div class="product-reviews-head">
                    <h2 class="detail-card-title">用户评价（{{ reviewCount }}）</h2>
                    <div class="product-reviews-summary" v-if="reviewCount">
                        <span class="product-reviews-avg">{{ reviewAvg }}</span>
                        <div>
                            <div class="stars">
                                <span v-for="n in 5" :key="n" :class="{ on: n <= Math.round(reviewAvg) }">★</span>
                            </div>
                            <div class="product-reviews-count">共 {{ reviewCount }} 条评价</div>
                        </div>
                    </div>
                </div>
                <div class="product-reviews-empty" v-if="!reviews.length">
                    暂无评价，购买并确认收货后可以来评价哦
                </div>
                <div class="review-item" v-for="r in reviews" :key="r.id">
                    <div class="review-avatar">{{ (r.username || '用').slice(0, 1).toUpperCase() }}</div>
                    <div class="review-body">
                        <div class="review-top">
                            <span class="review-user">{{ r.username }}</span>
                            <span class="stars review-stars">
                                <span v-for="n in 5" :key="n" :class="{ on: n <= r.rating }">★</span>
                            </span>
                            <span class="review-time">{{ r.createdAt }}</span>
                        </div>
                        <div class="review-content">{{ r.content }}</div>
                        <div class="review-images" v-if="r.images && r.images.length">
                            <img v-for="(img, idx) in r.images" :key="idx"
                                 :src="img" :alt="r.username + ' 晒图 ' + (idx + 1)"
                                 loading="lazy" decoding="async">
                        </div>
                    </div>
                </div>
            </div>

            <!-- 同店推荐 -->
            <div class="related" v-if="related.length">
                <div class="related-head">
                    <h2>同店推荐</h2>
                    <router-link to="/list" class="related-more">查看全部商品 →</router-link>
                </div>
                <div class="related-grid">
                    <Product v-for="item in related" :info="item" :key="item.id"></Product>
                </div>
            </div>
        </template>

        <!-- 联系卖家：购买前咨询商品 -->
        <chat-dialog :visible="chatVisible"
                     :product-id="id"
                     @close="chatVisible = false" />
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../api';
    import util from '../util';
    import Product from '../components/product.vue';
    import ChatDialog from '../components/chat-dialog.vue';
    export default {
        components: { Product, ChatDialog },
        data(){
            return {
                //获取路由中的参数
                id: parseInt(this.$route.params.id),
                product: null,
                loading: true,
                tip: '',
                // 商品评价
                reviews: [],
                reviewCount: 0,
                reviewAvg: 0,
                // 多图切换
                activeIndex: 0,
                // 收藏 / 对比
                favorited: false,
                favLoading: false,
                // 联系卖家对话框（购买前咨询）
                chatVisible: false,
                nowTick: Date.now(),
                nowTimer: null
            }
        },
        computed: {
            // 商品图集：主图 → 详情图 → 买家晒图（去重）
            galleryImages(){
                const p = this.product;
                if(!p) return [];
                const list = [];
                const push = (url) => {
                    const u = String(url || '').trim();
                    if(u && list.indexOf(u) < 0) list.push(u);
                };
                // 多图轮播（product_images）→ 主图 / 详情图 → 买家晒图（去重）
                (p.images || []).forEach(img => push(img));
                push(p.image);
                if(p.imageDetail && p.imageDetail !== p.image) push(p.imageDetail);
                (this.reviews || []).forEach(r => {
                    (r.images || []).forEach(img => push(img));
                });
                return list;
            },
            currentImage(){
                if(!this.product) return '';
                return this.galleryImages[this.activeIndex] || this.product.image;
            },
            compareIds(){
                return this.$store.state.compareIds || [];
            },
            compareCount(){
                return this.compareIds.length;
            },
            inCompare(){
                return !!this.product && this.compareIds.indexOf(Number(this.product.id)) > -1;
            },
            // 限时特惠倒计时文案
            promoRemainText(){
                const promo = this.product && this.product.promo;
                if(!promo || !promo.endsAt) return '';
                const left = Math.max(0, Math.floor((Number(promo.endsAt) - this.nowTick) / 1000));
                if(left <= 0) return '';
                const h = Math.floor(left / 3600);
                const m = Math.floor((left % 3600) / 60);
                const s = left % 60;
                const pad = n => (n < 10 ? '0' + n : '' + n);
                return (h > 0 ? h + ':' : '') + pad(m) + ':' + pad(s);
            },
            // 库存刷新提示（上次更新时间）
            stockUpdatedText(){
                const ts = Number(this.$store.state.stockUpdatedAt) || 0;
                if(!ts) return '';
                const d = new Date(ts);
                const p = n => (n < 10 ? '0' + n : '' + n);
                return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
            },
            stockRefreshSeconds(){
                return this.$store.state.stockRefreshSeconds || 1200;
            },
            stockRefreshLabel(){
                return util.refreshLabel(this.stockRefreshSeconds);
            },
            // 同店推荐：同店铺的其他商品，按销量取前 4 件
            related(){
                const list = this.$store.state.productList || [];
                if (!this.product) return [];
                return list
                    .filter(item => item.id !== this.product.id && item.seller === this.product.seller)
                    .sort((a, b) => b.sales - a.sales)
                    .slice(0, 4);
            }
        },
        watch: {
            // 轮询拿到新库存后同步当前商品（数量、售罄状态实时更新）
            '$store.state.productList'(){
                if(this.loading || !this.product) return;
                const fresh = this.$store.state.productList.find(item => item.id === this.id);
                if(fresh) this.product = fresh;
            },
            // 从「同店推荐」跳到另一个商品时组件会复用，需要重新加载
            '$route.params.id'(val){
                const nextId = parseInt(val);
                if(!Number.isFinite(nextId) || nextId === this.id) return;
                this.id = nextId;
                this.loading = true;
                this.product = null;
                this.reviews = [];
                this.reviewCount = 0;
                this.reviewAvg = 0;
                this.activeIndex = 0;
                this.tip = '';
                this.chatVisible = false;
                this.getProduct();
                this.getReviews();
                this.loadFavorite();
                window.scrollTo(0, 0);
            }
        },
        methods: {
            money(n){
                return util.money(n);
            },
            openChat(){
                this.chatVisible = true;
            },
            getProduct(){
                // 商品数据来自服务端（卖家后台维护，价格/库存都是最新的）
                this.$store.dispatch('getProductList').then(() => {
                    this.loading = false;
                    this.product = this.$store.state.productList.find(item => item.id === this.id) || null;
                });
            },
            getReviews(){
                api('/api/products/' + this.id + '/reviews').then(result => {
                    if(!result.ok) return;
                    this.reviews = result.data.reviews || [];
                    this.reviewCount = result.data.count || 0;
                    this.reviewAvg = result.data.average || 0;
                    // 图集可能因为晒图增加，确保当前下标不越界
                    if(this.activeIndex >= this.galleryImages.length) this.activeIndex = 0;
                }).catch(() => {});
            },
            selectImage(index){
                if(index < 0 || index >= this.galleryImages.length) return;
                this.activeIndex = index;
            },
            prevImage(){
                const len = this.galleryImages.length;
                if(len < 2) return;
                this.activeIndex = (this.activeIndex - 1 + len) % len;
            },
            nextImage(){
                const len = this.galleryImages.length;
                if(len < 2) return;
                this.activeIndex = (this.activeIndex + 1) % len;
            },
            loadFavorite(){
                if(!this.$store.state.token) return;
                api('/api/favorites')
                    .then(result => {
                        if(handleUnauthorized(result)) return;
                        if(!result.ok) return;
                        const list = result.data.products || [];
                        this.favorited = list.some(p => Number(p.id) === Number(this.id));
                    })
                    .catch(() => {});
            },
            showTip(msg){
                this.tip = msg;
                if(this.tipTimer) clearTimeout(this.tipTimer);
                this.tipTimer = setTimeout(() => { this.tip = ''; }, 2200);
            },
            toggleFavorite(){
                if(this.favLoading || !this.product) return;
                this.favLoading = true;
                api('/api/favorites/' + this.id + '/toggle', { method: 'POST' })
                    .then(result => {
                        this.favLoading = false;
                        if(handleUnauthorized(result)) return;
                        if(!result.ok){
                            this.showTip(result.data.message || '收藏操作失败');
                            return;
                        }
                        this.favorited = !!result.data.favorited;
                        this.showTip(result.data.message || (this.favorited ? '已收藏' : '已取消收藏'));
                    })
                    .catch(() => {
                        this.favLoading = false;
                        this.showTip('网络异常，请稍后重试');
                    });
            },
            toggleCompare(){
                if(!this.product) return;
                if(this.inCompare){
                    this.$store.commit('removeCompare', this.product.id);
                    this.showTip('已移出对比栏');
                    return;
                }
                if(this.compareIds.length >= 4){
                    this.showTip('对比栏最多放 4 件商品，请先到商品对比页移除');
                    return;
                }
                this.$store.commit('toggleCompare', this.product.id);
                this.showTip('已加入对比栏，可点击上方「去看看」对比');
            },
            handleAddCart(){
                if (!this.product) return;
                if (this.product.stock <= 0) {
                    this.tip = '该商品已售罄';
                    return;
                }
                // 购物车只能放同一家店铺的商品
                const cartSeller = this.$store.getters.cartSeller;
                if (cartSeller && this.product.seller && cartSeller !== this.product.seller) {
                    this.tip = '购物车中已有其他店铺的商品，请先结算或清空购物车后再添加';
                    return;
                }
                const inCart = this.$store.state.cartList.find(item => item.id === this.id);
                const count = inCart ? inCart.count : 0;
                if (count >= this.product.stock) {
                    this.tip = '库存仅剩 ' + this.product.stock + ' 件，已达购买上限';
                    return;
                }
                this.$store.commit('addCart', this.id);
                this.tip = '已加入购物车';
                if (this.tipTimer) clearTimeout(this.tipTimer);
                this.tipTimer = setTimeout(() => { this.tip = ''; }, 2000);
            }
        },
        mounted(){
            //初始化数据
            this.getProduct();
            this.getReviews();
            this.loadFavorite();
            this.nowTimer = setInterval(() => { this.nowTick = Date.now(); }, 1000);
        },
        beforeDestroy(){
            if (this.tipTimer) clearTimeout(this.tipTimer);
            if (this.nowTimer) clearInterval(this.nowTimer);
        }
    }
</script>
<!-- scoped属性表示只对当前组件有效，不影响其他组件 -->
<style scoped>
    .detail-page{
        max-width: 1240px;
        margin: 0 auto;
        padding: 20px 20px 56px;
    }
    .product-loading,
    .product-missing{
        padding: 80px 32px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
        text-align: center;
        color: #8b96a3;
        font-size: 14px;
    }
    .loading-spinner{
        width: 28px;
        height: 28px;
        margin: 0 auto 14px;
        border: 3px solid #e2e9f3;
        border-top-color: #2d8cf0;
        border-radius: 50%;
        animation: detail-spin .8s linear infinite;
    }
    @keyframes detail-spin{
        to{ transform: rotate(360deg); }
    }
    .missing-icon{
        margin-bottom: 10px;
        font-size: 30px;
    }
    .product-missing-link{
        display: inline-block;
        margin-top: 14px;
        padding: 9px 26px;
        font-size: 14px;
        color: #fff;
        background: #2d8cf0;
        border-radius: 999px;
    }
    /* 面包屑 */
    .detail-crumb{
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 14px;
        font-size: 13px;
        color: #8b96a3;
    }
    .detail-crumb a{
        color: #5c6b77;
    }
    .detail-crumb a:hover{
        color: #2d8cf0;
    }
    .crumb-sep{
        color: #c3ccd6;
    }
    .crumb-shop{
        color: #2d8cf0;
    }
    .crumb-now{
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    /* 商品主区 */
    .detail-hero{
        display: flex;
        gap: 30px;
        padding: 28px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 18px;
        box-shadow: 0 8px 26px rgba(31,42,55,.04);
    }
    .detail-gallery{
        flex: none;
        width: 44%;
        max-width: 460px;
    }
    .detail-img{
        position: relative;
        width: 100%;
        height: 0;
        padding-bottom: 100%;
        background: #fff;
        border: 1px solid #f0f3f7;
        border-radius: 14px;
        overflow: hidden;
    }
    .detail-img img{
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 26px;
        box-sizing: border-box;
    }
    .detail-soldout{
        position: absolute;
        left: 14px;
        top: 14px;
        padding: 4px 12px;
        font-size: 12px;
        color: #fff;
        background: rgba(31,42,55,.72);
        border-radius: 999px;
    }
    .detail-info{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
    }
    .detail-shop-row{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
    }
    .detail-shop{
        display: inline-flex;
        align-items: center;
        padding: 4px 12px;
        font-size: 12px;
        color: #5c6b77;
        background: #f4f7fb;
        border-radius: 999px;
    }
    .detail-shop b{
        margin-left: 4px;
        font-weight: 600;
        color: #2d8cf0;
    }
    .detail-badge{
        padding: 4px 10px;
        font-size: 12px;
        color: #0f8a4d;
        background: #eefaf2;
        border: 1px solid #d5f2e2;
        border-radius: 999px;
    }
    .detail-badge.off{
        color: #d92d20;
        background: #fef3f2;
        border-color: #fde2df;
    }
    .detail-name{
        margin-top: 14px;
        font-size: 24px;
        font-weight: 700;
        line-height: 1.4;
        color: #1f2a37;
    }
    .detail-rating{
        display: flex;
        align-items: center;
        gap: 6px;
        margin-top: 12px;
        font-size: 13px;
        color: #8b96a3;
    }
    .detail-rating b{
        color: #f59e0b;
        font-weight: 600;
    }
    .detail-rating-sep{
        color: #c3ccd6;
    }
    .stars span{
        color: #e2e7ee;
        font-size: 14px;
        line-height: 1;
    }
    .stars span.on{
        color: #f59e0b;
    }
    .detail-price-row{
        display: flex;
        align-items: flex-end;
        flex-wrap: wrap;
        gap: 6px 16px;
        margin-top: 16px;
        padding: 16px 18px;
        background: linear-gradient(120deg, #fff6f5 0%, #fffaf6 100%);
        border: 1px solid #ffe6e3;
        border-radius: 12px;
    }
    .detail-price{
        font-size: 34px;
        font-weight: 700;
        line-height: 1;
        color: #e4393c;
        letter-spacing: -.5px;
    }
    .detail-yen{
        margin-right: 2px;
        font-size: 18px;
        font-weight: 600;
    }
    .detail-stats{
        padding-bottom: 3px;
        font-size: 12.5px;
        color: #8b96a3;
    }
    .detail-stats i{
        margin: 0 4px;
        font-style: normal;
        color: #d3dae3;
    }
    .detail-stock-num{
        font-weight: 700;
        color: #0f8a4d;
    }
    .detail-stock-num.low{
        color: #d97706;
    }
    .detail-stock-live{
        margin-top: 6px;
        padding-left: 10px;
        font-size: 12px;
        color: #9aa5b1;
        border-left: 2px solid #d9ebff;
    }
    /* 卖点标签 */
    .detail-tags{
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 16px;
    }
    .detail-tag{
        padding: 6px 12px;
        font-size: 12.5px;
        line-height: 18px;
        color: #2d8cf0;
        background: #f1f7ff;
        border: 1px solid #dbeafe;
        border-radius: 8px;
    }
    /* 购买按钮 */
    .detail-buy{
        display: flex;
        gap: 12px;
        margin-top: 22px;
    }
    .detail-add{
        flex: 1;
        height: 48px;
        line-height: 48px;
        text-align: center;
        font-size: 15px;
        font-weight: 600;
        letter-spacing: 1px;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45 0%, #f5622b 100%);
        border-radius: 12px;
        box-shadow: 0 10px 20px rgba(245,98,43,.24);
        cursor: pointer;
        transition: transform .12s, box-shadow .2s, filter .2s;
    }
    .detail-add:hover{
        filter: brightness(1.04);
        box-shadow: 0 12px 24px rgba(245,98,43,.3);
    }
    .detail-add:active{
        transform: translateY(1px);
    }
    .detail-add.disabled{
        background: #c3ccd6;
        box-shadow: none;
        cursor: not-allowed;
    }
    .detail-go-cart{
        flex: none;
        height: 48px;
        line-height: 46px;
        padding: 0 24px;
        font-size: 14px;
        color: #2d8cf0;
        background: #fff;
        border: 1px solid #bcdcff;
        border-radius: 12px;
        transition: all .18s;
    }
    .detail-go-cart:hover{
        background: #eff6ff;
        border-color: #2d8cf0;
    }
    .detail-consult-btn{
        flex: none;
        height: 48px;
        line-height: 46px;
        padding: 0 18px;
        font-size: 14px;
        font-weight: 500;
        color: #c85a12;
        background: #fff8f1;
        border: 1px solid #ffd7b5;
        border-radius: 12px;
        cursor: pointer;
        white-space: nowrap;
        transition: all .18s;
    }
    .detail-consult-btn span{
        font-size: 14px;
    }
    .detail-consult-btn:hover{
        background: #fff1e4;
        border-color: #ffb27a;
    }
    .detail-policy-pill{
        padding: 3px 10px;
        font-size: 12px;
        line-height: 18px;
        border-radius: 999px;
        border: 1px solid transparent;
        white-space: nowrap;
    }
    .detail-policy-pill.seven{
        color: #0f8a4d;
        background: #eefaf2;
        border-color: #c5ecd8;
    }
    .detail-policy-pill.review{
        color: #b25a08;
        background: #fff6e8;
        border-color: #ffe1bd;
    }
    .detail-policy-note{
        margin-top: 14px;
        padding: 12px 14px;
        border-radius: 12px;
        border: 1px solid #e6ebf2;
        background: #fafbfd;
    }
    .detail-policy-note.seven{
        background: #f3fbf6;
        border-color: #d5f0e1;
    }
    .detail-policy-note.review{
        background: #fffaf3;
        border-color: #ffe6c9;
    }
    .detail-policy-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 4px;
    }
    .detail-policy-head b{
        font-size: 13.5px;
        color: #1f2a37;
    }
    .detail-policy-note.seven .detail-policy-head b{ color: #0f8a4d; }
    .detail-policy-note.review .detail-policy-head b{ color: #b25a08; }
    .detail-policy-ask{
        flex: none;
        padding: 0;
        font-size: 12.5px;
        color: #2d8cf0;
        background: none;
        border: none;
        cursor: pointer;
    }
    .detail-policy-ask:hover{ text-decoration: underline; }
    .detail-policy-note p{
        font-size: 12.5px;
        line-height: 1.65;
        color: #5c6875;
    }
    .detail-tip{
        margin-top: 10px;
        padding: 8px 12px;
        font-size: 13px;
        color: #0f8a4d;
        background: #eefaf2;
        border: 1px solid #d5f2e2;
        border-radius: 8px;
    }
    .detail-services{
        display: flex;
        flex-wrap: wrap;
        gap: 18px;
        margin-top: 18px;
        padding-top: 16px;
        border-top: 1px dashed #eef1f5;
        font-size: 12.5px;
        color: #8b96a3;
    }
    .detail-services span::before{
        content: '✓';
        margin-right: 5px;
        color: #14a074;
        font-weight: 700;
    }
    /* 内容卡片 */
    .detail-card{
        margin-top: 22px;
        padding: 26px 28px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 18px;
    }
    .detail-card-title{
        font-size: 18px;
        font-weight: 600;
        color: #1f2a37;
    }
    .detail-desc{
        margin-top: 14px;
        font-size: 14.5px;
        line-height: 1.95;
        color: #4a5a6a;
        text-align: justify;
    }
    /* 规格参数表 */
    .detail-params{
        margin-top: 24px;
    }
    .detail-params-title{
        margin-bottom: 12px;
        font-size: 15px;
        font-weight: 600;
        color: #1f2a37;
    }
    .detail-params-table{
        border: 1px solid #eef1f5;
        border-radius: 10px;
        overflow: hidden;
    }
    .detail-params-table table{
        width: 100%;
        border-collapse: collapse;
        font-size: 13.5px;
    }
    .detail-params-table th{
        width: 150px;
        padding: 12px 16px;
        font-weight: 400;
        text-align: left;
        white-space: nowrap;
        color: #7a8794;
        background: #f8fafc;
        border-bottom: 1px solid #eef1f5;
        border-right: 1px solid #eef1f5;
    }
    .detail-params-table td{
        padding: 12px 16px;
        color: #3c4854;
        line-height: 1.7;
        border-bottom: 1px solid #eef1f5;
    }
    .detail-params-table tr:last-child th,
    .detail-params-table tr:last-child td{
        border-bottom: none;
    }
    .detail-detail-img{
        display: block;
        width: 56%;
        max-width: 520px;
        margin: 28px auto 0;
        border-radius: 12px;
    }
    /* 用户评价 */
    .product-reviews-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: 14px;
        border-bottom: 1px solid #eef1f5;
    }
    .product-reviews-summary{
        display: flex;
        align-items: center;
        gap: 10px;
    }
    .product-reviews-avg{
        font-size: 30px;
        font-weight: 700;
        color: #f59e0b;
    }
    .product-reviews-count{
        margin-top: 3px;
        font-size: 12px;
        color: #8b96a3;
    }
    .product-reviews-empty{
        padding: 34px 0 10px;
        text-align: center;
        font-size: 13px;
        color: #8b96a3;
    }
    .review-item{
        display: flex;
        gap: 12px;
        padding: 16px 0;
        border-bottom: 1px dashed #eef1f5;
    }
    .review-item:last-child{
        border-bottom: none;
        padding-bottom: 0;
    }
    .review-avatar{
        flex-shrink: 0;
        width: 38px;
        height: 38px;
        line-height: 38px;
        text-align: center;
        font-size: 14px;
        font-weight: 600;
        color: #fff;
        background: linear-gradient(135deg, #4f9cf7 0%, #2d8cf0 100%);
        border-radius: 50%;
    }
    .review-body{
        flex: 1;
        min-width: 0;
    }
    .review-top{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        font-size: 13px;
    }
    .review-user{
        font-weight: 600;
        color: #1f2a37;
    }
    .review-stars span{
        font-size: 13px;
    }
    .review-time{
        margin-left: auto;
        font-size: 12px;
        color: #9aa5b1;
    }
    .review-content{
        margin-top: 6px;
        font-size: 14px;
        line-height: 1.8;
        color: #3c4854;
        word-break: break-word;
    }
    /* 同店推荐 */
    .related{
        margin-top: 30px;
    }
    .related-head{
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin-bottom: 14px;
    }
    .related-head h2{
        font-size: 19px;
        font-weight: 700;
        color: #1f2a37;
    }
    .related-more{
        font-size: 13px;
        color: #2d8cf0;
    }
    .related-more:hover{
        text-decoration: underline;
    }
    .related-grid{
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 18px;
    }
    /* 响应式 */
    @media (max-width: 900px){
        .detail-hero{
            flex-direction: column;
            gap: 20px;
            padding: 18px;
        }
        .detail-gallery{
            width: 100%;
            max-width: 100%;
        }
        .detail-name{
            font-size: 20px;
        }
        .detail-price{
            font-size: 28px;
        }
        .detail-card{
            padding: 20px 18px;
        }
        .related-grid{
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
        }
    }

    /* ---------- 多图缩略图 ---------- */
    .detail-thumbs{
        display: flex;
        gap: 8px;
        margin-top: 10px;
        overflow-x: auto;
        padding-bottom: 2px;
    }
    .detail-thumb{
        flex: none;
        width: 58px;
        height: 58px;
        padding: 4px;
        background: #fff;
        border: 1.5px solid #eef1f5;
        border-radius: 10px;
        cursor: pointer;
        box-sizing: border-box;
        transition: border-color .16s, box-shadow .16s;
    }
    .detail-thumb img{
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
    }
    .detail-thumb:hover{
        border-color: #bcdcff;
    }
    .detail-thumb.on{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 2px rgba(45,140,240,.14);
    }
    .detail-promo-flag{
        position: absolute;
        right: 14px;
        top: 14px;
        padding: 4px 12px;
        font-size: 12px;
        font-weight: 700;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45, #f5222d);
        border-radius: 999px;
        box-shadow: 0 6px 14px rgba(245,34,45,.24);
    }
    /* ---------- 限时特惠提示条 ---------- */
    .detail-promo-bar{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px 10px;
        margin-top: 12px;
        padding: 8px 12px;
        font-size: 12.5px;
        color: #b45309;
        background: linear-gradient(90deg, #fff4ee 0%, #fffbeb 100%);
        border: 1px solid #ffddc7;
        border-radius: 10px;
    }
    .detail-promo-tag{
        padding: 2px 9px;
        font-weight: 700;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45, #f5222d);
        border-radius: 999px;
    }
    .detail-promo-text{
        flex: 1;
        min-width: 0;
    }
    .detail-promo-time{
        font-weight: 600;
        color: #e4393c;
        font-family: Consolas, Monaco, monospace;
        white-space: nowrap;
    }
    .detail-origin{
        margin-left: 6px;
        font-size: 14px;
        font-weight: 400;
        font-style: normal;
        color: #a8b2bd;
        text-decoration: line-through;
        letter-spacing: 0;
    }
    /* ---------- 收藏 / 对比 ---------- */
    .detail-extra{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 12px;
    }
    .detail-extra-btn{
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 36px;
        padding: 0 16px;
        font-size: 13px;
        font-weight: 600;
        font-family: inherit;
        color: #5c6b77;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 999px;
        cursor: pointer;
        transition: all .16s;
    }
    .detail-extra-btn:hover:not(:disabled){
        border-color: #bcdcff;
        color: #2d8cf0;
        background: #f5faff;
    }
    .detail-extra-btn:disabled{
        opacity: .6;
        cursor: not-allowed;
    }
    .detail-extra-icon{
        font-size: 15px;
        line-height: 1;
    }
    .detail-extra-btn.fav.on{
        color: #e4393c;
        background: #fff5f5;
        border-color: #ffc9c7;
    }
    .detail-extra-btn.cmp.on{
        color: #fff;
        background: #2d8cf0;
        border-color: #2d8cf0;
    }
    .detail-extra-link{
        font-size: 12.5px;
        color: #2d8cf0;
    }
    .detail-extra-link:hover{
        text-decoration: underline;
    }
    /* 评价晒图 */
    .review-images{
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 10px;
    }
    .review-images img{
        width: 74px;
        height: 74px;
        object-fit: cover;
        border: 1px solid #eef1f5;
        border-radius: 8px;
        background: #fafbfc;
        cursor: zoom-in;
    }
    @media (max-width: 900px){
        .detail-origin{ font-size: 13px; }
        .detail-promo-flag{ right: 10px; top: 10px; }
    }
    @media (max-width: 560px){
        .detail-buy{ flex-wrap: wrap; gap: 10px; }
        .detail-add{ flex: 1 1 100%; }
        .detail-consult-btn,
        .detail-go-cart{ flex: 1; padding: 0 12px; text-align: center; }
        .detail-shop-row{ flex-wrap: wrap; }
        .detail-policy-head{ flex-wrap: wrap; }
    }

    /* ---------- 多图轮播左右切换 / 计数 ---------- */
    .detail-nav{
        position: absolute;
        top: 50%;
        z-index: 3;
        width: 34px;
        height: 34px;
        margin-top: -17px;
        font-size: 22px;
        line-height: 30px;
        text-align: center;
        color: #4a5a6a;
        background: rgba(255,255,255,.9);
        border: 1px solid #e5eaf1;
        border-radius: 50%;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(31,42,55,.1);
        transition: all .16s;
    }
    .detail-nav:hover{
        color: #fff;
        background: #2d8cf0;
        border-color: #2d8cf0;
    }
    .detail-nav.prev{ left: 12px; }
    .detail-nav.next{ right: 12px; }
    .detail-img-count{
        position: absolute;
        right: 14px;
        bottom: 14px;
        z-index: 3;
        padding: 2px 9px;
        font-size: 12px;
        color: #fff;
        background: rgba(31,42,55,.55);
        border-radius: 999px;
    }
    .detail-shop-logo{
        width: 20px;
        height: 20px;
        margin-right: 5px;
        object-fit: cover;
        border-radius: 50%;
        border: 1px solid #e5eaf1;
    }
    .detail-shop-intro{
        margin-top: 10px;
        padding: 8px 12px;
        font-size: 12.5px;
        line-height: 1.6;
        color: #5c6b77;
        background: #f8fafc;
        border: 1px solid #eef1f5;
        border-radius: 10px;
    }
    /* ---------- 富文本商品详情 ---------- */
    .detail-rich{
        margin-top: 16px;
        font-size: 14.5px;
        line-height: 1.9;
        color: #4a5a6a;
        word-break: break-word;
    }
    .detail-rich >>> h2,
    .detail-rich >>> h3,
    .detail-rich >>> h4{
        margin: 20px 0 10px;
        font-size: 16px;
        font-weight: 600;
        color: #1f2a37;
        padding-left: 10px;
        border-left: 3px solid #2d8cf0;
    }
    .detail-rich >>> p{
        margin: 10px 0;
    }
    .detail-rich >>> ul,
    .detail-rich >>> ol{
        margin: 10px 0;
        padding-left: 22px;
    }
    .detail-rich >>> li{
        margin: 5px 0;
    }
    .detail-rich >>> img{
        display: block;
        max-width: 100%;
        margin: 14px auto;
        border-radius: 12px;
    }
    .detail-rich >>> blockquote{
        margin: 16px 0;
        padding: 12px 16px;
        font-size: 13px;
        color: #7a8794;
        background: #f8fafc;
        border-left: 3px solid #cfe3fa;
        border-radius: 0 10px 10px 0;
    }
    .detail-rich >>> table{
        width: 100%;
        margin: 12px 0;
        border-collapse: collapse;
        font-size: 13.5px;
    }
    .detail-rich >>> th,
    .detail-rich >>> td{
        padding: 9px 12px;
        text-align: left;
        border: 1px solid #eef1f5;
    }
    .detail-rich >>> th{
        color: #7a8794;
        background: #f8fafc;
        font-weight: 400;
    }
    .detail-rich >>> a{
        color: #2d8cf0;
    }
    @media (max-width: 640px){
        .detail-nav{
            width: 30px;
            height: 30px;
            line-height: 26px;
            font-size: 19px;
        }
        .detail-rich{
            font-size: 14px;
        }
    }
</style>
