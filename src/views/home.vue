<template>
    <div class="mall-home">
        <!-- 运营公告条（卖家后台可配置） -->
        <div class="mall-notice" v-if="siteLoaded && site.announcement.enabled && site.announcement.text">
            <span class="mall-notice-icon">📢</span>
            <span class="mall-notice-text">{{ site.announcement.text }}</span>
            <router-link to="/coupons" class="mall-notice-link">去领券 →</router-link>
        </div>

        <!-- 搜索区（Logo + 搜索框 + 购物车 + 热搜词） -->
        <section class="mall-search-band">
            <div class="mall-search-inner">
                <router-link to="/home" class="mall-brand">
                    <span class="mall-logo">购</span>
                    <span class="mall-brand-text">
                        <b>好物集市</b>
                        <small>三店直营 · 校园精选</small>
                    </span>
                </router-link>

                <div class="mall-search-wrap">
                    <SearchBox ref="searchBox"
                               variant="home"
                               placeholder="搜索耳机、键盘、保温杯、双肩包…"
                               @search="doSearch"></SearchBox>
                </div>

                <router-link to="/cart" class="mall-cart-btn">
                    <span class="mall-cart-icon">🛒</span>
                    <span class="mall-cart-label">购物车</span>
                    <span class="mall-cart-num" v-if="cartCount">{{ cartCount }}</span>
                </router-link>
            </div>
            <div class="mall-hotwords">
                <span class="mall-hotwords-label">热搜：</span>
                <a v-for="w in hotWords" :key="w" @click="searchWord(w)">{{ w }}</a>
            </div>
        </section>

        <!-- 首屏三栏：分类 + 轮播 + 侧栏 -->
        <section class="mall-hero">
            <!-- 左侧分类栏 -->
            <aside class="mall-cats">
                <div class="mall-cats-head">
                    <h3>商品分类</h3>
                    <router-link to="/list" class="mall-cats-all">全部 ›</router-link>
                </div>
                <router-link v-for="c in catList" :key="'c-' + c.name" :to="c.to" class="mall-cat-link">
                    <span class="mall-cat-emoji" :style="{ background: c.bg }">{{ c.icon }}</span>
                    <span class="mall-cat-name">{{ c.name }}</span>
                    <span class="mall-cat-count">{{ c.count }}</span>
                </router-link>
            </aside>

            <!-- 中间轮播 -->
            <div class="mall-carousel" @mouseenter="stopAuto" @mouseleave="startAuto">
                <div class="mall-track" :style="{ transform: 'translateX(-' + current * 100 + '%)' }">
                    <div v-for="(s, i) in slides" :key="i" class="mall-slide" :class="'tone-' + s.tone">
                        <div class="mall-slide-copy">
                            <span class="mall-slide-tag">{{ s.tag }}</span>
                            <h2>{{ s.title }}</h2>
                            <p>{{ s.sub }}</p>
                            <router-link :to="s.to" class="mall-slide-btn">{{ s.btn }} →</router-link>
                        </div>
                        <div class="mall-slide-img">
                            <img :src="s.img" :alt="s.title" loading="lazy" decoding="async">
                        </div>
                    </div>
                </div>
                <button class="mall-arrow left" type="button" aria-label="上一张" @click="prev">‹</button>
                <button class="mall-arrow right" type="button" aria-label="下一张" @click="next">›</button>
                <div class="mall-dots">
                    <span v-for="(s, i) in slides" :key="i" :class="{ on: i === current }" @click="current = i"></span>
                </div>
            </div>

            <!-- 右侧：优惠券 + 热销榜 -->
            <aside class="mall-side">
                <div class="mall-coupon">
                    <div class="mall-coupon-top">
                        <span>平台优惠券</span>
                        <small>{{ mainCoupon.minAmount > 0 ? '满 ' + mainCoupon.minAmount + ' 可用' : '无门槛' }}</small>
                    </div>
                    <div class="mall-coupon-value">
                        <b><i>¥</i>{{ mainCoupon.amount }}</b>
                        <span>{{ mainCoupon.remark || '全场通用' }}</span>
                    </div>
                    <div class="mall-coupon-code">
                        <span>码</span><code>{{ mainCoupon.code }}</code>
                        <button type="button" @click="copyCode(mainCoupon.code)">
                            {{ copied === mainCoupon.code ? '已复制' : '复制' }}
                        </button>
                    </div>
                    <button type="button"
                            class="mall-coupon-claim"
                            :class="{ done: mainCoupon.claimed && !mainCoupon.used, used: mainCoupon.used }"
                            :disabled="claiming"
                            @click="handleClaim">
                        <template v-if="mainCoupon.used">已使用</template>
                        <template v-else-if="mainCoupon.claimed">已领取 · 去购物车使用 →</template>
                        <template v-else>{{ claiming ? '领取中…' : '立即领取' }}</template>
                    </button>
                    <router-link to="/coupons" class="mall-coupon-more">进入领券中心，查看全部优惠券 →</router-link>
                    <div class="mall-coupon-msg" v-if="couponMsg">{{ couponMsg }}</div>
                </div>

                <div class="mall-top3">
                    <h4>热销榜 TOP3</h4>
                    <router-link v-for="(p, i) in top3" :key="p.id" :to="'/product/' + p.id" class="mall-top3-item">
                        <i :class="'no-' + i">{{ i + 1 }}</i>
                        <img :src="p.image" :alt="p.name" loading="lazy" decoding="async">
                        <div class="mall-top3-info">
                            <b>{{ p.name }}</b>
                            <span>¥{{ p.cost }}</span>
                        </div>
                    </router-link>
                </div>
            </aside>
        </section>

        <!-- 限时特惠（卖家后台可配置，倒计时结束自动隐藏） -->
        <section class="mall-flash" v-if="activeFlash && flashProducts.length">
            <div class="mall-flash-head">
                <div class="mall-flash-title">
                    <span class="mall-flash-badge">⚡ {{ activeFlash.title }}</span>
                    <span class="mall-flash-sub">指定商品立减 {{ activeFlash.discountPercent }}%，抢完即止</span>
                </div>
                <div class="mall-flash-count">距结束 <b>{{ flashRemain }}</b></div>
            </div>
            <div class="mall-flash-grid">
                <router-link v-for="p in flashProducts" :key="'flash-' + p.id"
                             :to="'/product/' + p.id" class="mall-flash-item">
                    <div class="mall-flash-thumb">
                        <img :src="p.image" :alt="p.name" loading="lazy" decoding="async">
                        <span class="mall-flash-off">-{{ p.promo.discountPercent }}%</span>
                    </div>
                    <div class="mall-flash-name">{{ p.name }}</div>
                    <div class="mall-flash-price">
                        <b>¥{{ money(p.cost) }}</b>
                        <em>¥{{ money(p.originalCost) }}</em>
                    </div>
                </router-link>
            </div>
        </section>

        <!-- 快捷分类入口 -->
        <section class="mall-quick">
            <router-link v-for="c in catList" :key="'q-' + c.name" :to="c.to" class="mall-quick-item">
                <span class="mall-quick-emoji" :style="{ background: c.bg }">{{ c.icon }}</span>
                <b>{{ c.name }}</b>
                <small>{{ productLoaded ? c.count + ' 件' : '…' }}</small>
            </router-link>
        </section>

        <!-- 新品上架 -->
        <section class="mall-section" v-if="productLoaded && newProducts.length">
            <div class="mall-section-head">
                <div>
                    <h2>新品上架</h2>
                    <p>最近上架的新鲜好物，抢先体验</p>
                </div>
                <router-link to="/list" class="mall-more">查看全部商品 →</router-link>
            </div>
            <div class="mall-feed-grid mall-new-grid">
                <Product v-for="item in newProducts" :info="item" :key="'new-' + item.id"></Product>
            </div>
        </section>

        <!-- 店铺专区 -->
        <section class="mall-section" v-if="productLoaded && shopCards.length">
            <div class="mall-section-head">
                <div>
                    <h2>三店直营</h2>
                    <p>每家店都有自己的拿手好物，挑一家进去慢慢逛</p>
                </div>
                <router-link to="/list" class="mall-more">查看全部商品 →</router-link>
            </div>
            <div class="mall-shops">
                <router-link v-for="(shop, index) in shopCards" :key="shop.name"
                             :to="{ path: '/list', query: { shop: shop.name } }"
                             class="mall-shop">
                    <div class="mall-shop-head">
                        <span class="mall-shop-badge" :class="'tone-' + (index % 3)">
                            <img v-if="shop.logo" :src="shop.logo" :alt="shop.name">
                            <template v-else>{{ shop.short }}</template>
                        </span>
                        <div class="mall-shop-title">
                            <h3>{{ shop.name }}</h3>
                            <p>{{ shop.tip }} · {{ shop.count }} 件在售</p>
                        </div>
                        <span class="mall-shop-go">进店 →</span>
                    </div>
                    <div class="mall-shop-thumbs">
                        <img v-for="p in shop.thumbs" :key="p.id" :src="p.image" :alt="p.name"
                             loading="lazy" decoding="async">
                    </div>
                </router-link>
            </div>
        </section>

        <!-- 精选推荐（带排序 Tab；商品未加载时显示骨架屏） -->
        <section class="mall-section">
            <div class="mall-section-head mall-feed-head">
                <div class="mall-tabs" v-if="productLoaded">
                    <button v-for="t in tabs" :key="t.key" type="button"
                            class="mall-tab" :class="{ on: tab === t.key }"
                            @click="tab = t.key">{{ t.label }}</button>
                </div>
                <h2 v-else class="mall-feed-skeleton-title">精选推荐</h2>
                <router-link to="/list" class="mall-more">查看全部商品 →</router-link>
            </div>
            <div class="mall-feed-grid" v-if="productLoaded">
                <Product v-for="item in feedList" :info="item" :key="item.id"></Product>
            </div>
            <div class="mall-feed-grid" v-else>
                <div class="mall-skeleton-card" v-for="n in 8" :key="'sk-' + n">
                    <div class="mall-sk-block mall-sk-thumb"></div>
                    <div class="mall-sk-line mall-sk-w80"></div>
                    <div class="mall-sk-line mall-sk-w50"></div>
                </div>
            </div>
        </section>

        <!-- 服务承诺 -->
        <div class="mall-promise">
            <div class="mall-promise-item">
                <span>🏬</span>
                <div><b>三店直营</b><small>商品均由店铺直接上架</small></div>
            </div>
            <div class="mall-promise-item">
                <span>📦</span>
                <div><b>库存实时同步</b><small>下单即扣库存，售罄自动下架</small></div>
            </div>
            <div class="mall-promise-item">
                <span>💬</span>
                <div><b>真实评价</b><small>确认收货后即可评价晒单</small></div>
            </div>
            <div class="mall-promise-item">
                <span>↩️</span>
                <div><b>售后可退</b><small>发起退货，商家审核后处理</small></div>
            </div>
        </div>
    </div>
</template>

<script>
    import Product from '../components/product.vue';
    import SearchBox from '../components/search-box.vue';
    import { api, handleUnauthorized } from '../api';
    import util from '../util';

    const SHOP_TIPS = {
        '声动影音馆': '耳机、音箱一站挑',
        '极客外设馆': '键盘、鼠标、手表',
        '生活优选馆': '背包、水杯、家居小物'
    };

    export default {
        name: 'home',
        components: { Product, SearchBox },
        data(){
            return {
                keyword: '',
                tab: 'recommend',
                current: 0,
                timer: null,
                copied: '',
                // 领券中心数据 & 领取状态
                coupons: [],
                claiming: false,
                couponMsg: '',
                hotWords: ['耳机', '键盘', '鼠标', '保温杯', '双肩包', '台灯'],
                tabs: [
                    { key: 'recommend', label: '综合推荐' },
                    { key: 'sales', label: '销量优先' },
                    { key: 'price-asc', label: '低价优先' }
                ],
                // 真实商品分类树（/api/categories），加载失败时退回下面的静态兜底
                categories: [],
                shopList: [],
                cats: [
                    { name: '耳机音箱', icon: '🎧', bg: '#e8f3ff', shop: '声动影音馆', to: { path: '/list', query: { shop: '声动影音馆' } } },
                    { name: '键盘', icon: '⌨️', bg: '#eef0ff', keyword: '键盘', to: { path: '/list', query: { keyword: '键盘' } } },
                    { name: '鼠标', icon: '🖱️', bg: '#e8f7f4', keyword: '鼠标', to: { path: '/list', query: { keyword: '鼠标' } } },
                    { name: '智能穿戴', icon: '⌚', bg: '#f0edff', keyword: '智能', to: { path: '/list', query: { keyword: '智能' } } },
                    { name: '双肩包', icon: '🎒', bg: '#fff2e6', keyword: '双肩包', to: { path: '/list', query: { keyword: '双肩包' } } },
                    { name: '保温杯', icon: '☕', bg: '#fff4e0', keyword: '保温杯', to: { path: '/list', query: { keyword: '保温杯' } } },
                    { name: '护眼台灯', icon: '💡', bg: '#fff8df', keyword: '台灯', to: { path: '/list', query: { keyword: '台灯' } } },
                    { name: '桌面小物', icon: '🧺', bg: '#eef8ea', keyword: '桌面', to: { path: '/list', query: { keyword: '桌面' } } }
                ],
                // 运营配置未加载 / 加载失败时的兜底轮播
                fallbackSlides: [
                    {
                        tag: '声动影音馆 · 影音焕新',
                        title: '耳机音箱 低至 ¥159',
                        sub: 'AirPods、Bose 降噪耳机、桌面音箱，一站听个够',
                        btn: '去影音馆',
                        to: { path: '/list', query: { shop: '声动影音馆' } },
                        img: '/images/airPods.jpg',
                        tone: 'blue'
                    },
                    {
                        tag: '极客外设馆 · 桌面升级',
                        title: '机械键盘 无线鼠标',
                        sub: '68 键三模、人体工学垂直鼠标，手感一步到位',
                        btn: '去外设馆',
                        to: { path: '/list', query: { shop: '极客外设馆' } },
                        img: '/images/kb87.jpg',
                        tone: 'indigo'
                    },
                    {
                        tag: '生活优选馆 · 日常好物',
                        title: '通勤背包与桌面小物',
                        sub: '双肩包、保温杯、台灯、收纳盒，日子过得更顺手',
                        btn: '去生活馆',
                        to: { path: '/list', query: { shop: '生活优选馆' } },
                        img: '/images/backpack2.jpg',
                        tone: 'amber'
                    }
                ],
                // 运营配置（轮播图 / 公告 / 限时特惠），由 /api/site 提供
                siteLoaded: false,
                site: {
                    banners: null,
                    announcement: { enabled: true, text: '' },
                    flash: { enabled: false, title: '', discountPercent: 0, endsAt: 0, productIds: [] }
                },
                nowTick: Date.now(),
                flashTimer: null
            };
        },
        computed: {
            productLoaded(){
                return this.$store.state.productLoaded;
            },
            // 轮播：优先使用卖家后台配置的轮播图
            slides(){
                const banners = this.site.banners;
                if(this.siteLoaded && Array.isArray(banners) && banners.length){
                    return banners.map(b => ({
                        tag: b.tag,
                        title: b.title,
                        sub: b.sub,
                        btn: b.btn,
                        img: b.img,
                        tone: b.tone,
                        to: this.parseTo(b.to)
                    }));
                }
                return this.fallbackSlides;
            },
            // 生效中的限时特惠（开启 + 未到期 + 有参与商品）
            activeFlash(){
                const f = this.site.flash || {};
                if(!f.enabled || !(Number(f.endsAt) > this.nowTick)) return null;
                return f;
            },
            flashProducts(){
                const f = this.activeFlash;
                if(!f) return [];
                const ids = (f.productIds || []).map(Number);
                return this.list.filter(p => ids.indexOf(Number(p.id)) > -1 && p.promo);
            },
            flashRemain(){
                const f = this.activeFlash;
                if(!f) return '00:00:00';
                const left = Math.max(0, Math.floor((Number(f.endsAt) - this.nowTick) / 1000));
                const h = Math.floor(left / 3600);
                const m = Math.floor((left % 3600) / 60);
                const s = left % 60;
                const pad = n => (n < 10 ? '0' + n : '' + n);
                return pad(h) + ':' + pad(m) + ':' + pad(s);
            },
            // 新品上架：按商品 id 倒序取最近上架的 4 件
            newProducts(){
                return [...this.list].sort((a, b) => b.id - a.id).slice(0, 4);
            },
            list(){
                return this.$store.state.productList;
            },
            shops(){
                return this.$store.getters.shops;
            },
            cartCount(){
                return this.$store.state.cartList.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
            },
            // 左侧分类栏 / 快捷分类入口：优先使用服务端真实分类树（5 个一级分类，各带二级分类）
            catList(){
                if(this.categories.length){
                    const bgs = ['#e8f3ff', '#eef0ff', '#e8f7f4', '#f0edff', '#fff2e6', '#fff4e0'];
                    return this.categories.map((c, i) => ({
                        id: c.id,
                        name: c.name,
                        icon: c.icon || '🛍️',
                        bg: bgs[i % bgs.length],
                        count: Number(c.productCount) || 0,
                        children: c.children || [],
                        to: { path: '/list', query: { category: String(c.id) } }
                    }));
                }
                return this.cats.map(c => Object.assign({}, c, {
                    count: this.list.filter(p => this.matchCat(p, c)).length
                }));
            },
            shopCards(){
                return this.shops.map(name => {
                    const items = this.list.filter(item => item.shopName === name);
                    const info = this.shopList.find(s => s.name === name) || {};
                    return {
                        name,
                        short: name.slice(0, 1),
                        logo: info.logo || '',
                        count: items.length,
                        tip: info.intro || SHOP_TIPS[name] || '进店看看',
                        thumbs: items.slice(0, 3)
                    };
                });
            },
            hotList(){
                return [...this.list].sort((a, b) => (b.sales || 0) - (a.sales || 0));
            },
            top3(){
                return this.hotList.slice(0, 3);
            },
            feedList(){
                let arr = [...this.list];
                if(this.tab === 'sales'){
                    arr.sort((a, b) => (b.sales || 0) - (a.sales || 0));
                }else if(this.tab === 'price-asc'){
                    arr.sort((a, b) => a.cost - b.cost);
                }
                return arr.slice(0, 8);
            },
            // 首页主推优惠券：优先 wlgc2401，其次面额最大的启用券；未加载到时给默认展示
            mainCoupon(){
                const list = this.coupons || [];
                if(list.length){
                    return list.find(c => c.code === 'wlgc2401') || list.slice().sort((a, b) => b.amount - a.amount)[0];
                }
                return {
                    code: 'wlgc2401',
                    amount: 200,
                    minAmount: 1000,
                    remark: '全场通用，满 1000 可用',
                    claimed: false,
                    used: false
                };
            }
        },
        mounted(){
            this.$store.dispatch('getProductList');
            this.loadCoupons();
            this.loadSite();
            this.loadCategories();
            this.startAuto();
            // 限时特惠倒计时，每秒刷新一次
            this.flashTimer = setInterval(() => { this.nowTick = Date.now(); }, 1000);
        },
        beforeDestroy(){
            this.stopAuto();
            if(this.flashTimer) clearInterval(this.flashTimer);
        },
        methods: {
            money(n){
                return util.money(n);
            },
            // 把后台配置的跳转地址（如 /list?shop=xx）解析成路由 location
            parseTo(str){
                const raw = String(str || '/list').trim() || '/list';
                const idx = raw.indexOf('?');
                if(idx < 0) return { path: raw };
                const path = raw.slice(0, idx) || '/list';
                const query = {};
                raw.slice(idx + 1).split('&').forEach(pair => {
                    if(!pair) return;
                    const eq = pair.indexOf('=');
                    const k = eq < 0 ? pair : pair.slice(0, eq);
                    const v = eq < 0 ? '' : pair.slice(eq + 1);
                    try {
                        query[decodeURIComponent(k)] = decodeURIComponent(v);
                    } catch (e) {
                        query[k] = v;
                    }
                });
                return { path: path, query: query };
            },
            loadSite(){
                api('/api/site')
                    .then(result => {
                        if(!result.ok) return;
                        const data = result.data || {};
                        this.site = {
                            banners: Array.isArray(data.banners) ? data.banners : null,
                            announcement: data.announcement || { enabled: false, text: '' },
                            flash: data.flash || { enabled: false, title: '', discountPercent: 0, endsAt: 0, productIds: [] }
                        };
                        this.siteLoaded = true;
                        // 轮播数量变化后重置到第一张
                        this.current = 0;
                    })
                    .catch(() => {});
            },
            matchCat(p, c){
                if(c.shop) return p.shopName === c.shop;
                const kw = (c.keyword || '').toLowerCase();
                return ['name', 'brand', 'shopName'].some(k => (p[k] || '').toLowerCase().indexOf(kw) > -1);
            },
            doSearch(word){
                const kw = String(word === undefined ? this.keyword : word).trim();
                this.keyword = kw;
                this.$router.push(kw ? { path: '/list', query: { keyword: kw } } : { path: '/list' });
            },
            searchWord(word){
                this.keyword = word;
                if(this.$refs.searchBox) this.$refs.searchBox.saveHistory(word);
                this.doSearch(word);
            },
            loadCategories(){
                api('/api/categories').then(result => {
                    if(result.ok) this.categories = result.data.categories || [];
                }).catch(() => {});
                api('/api/shops').then(result => {
                    if(result.ok) this.shopList = result.data.shops || [];
                }).catch(() => {});
            },
            loadCoupons(){
                return api('/api/coupons')
                    .then(result => {
                        if(handleUnauthorized(result)) return;
                        if(result.ok) this.coupons = result.data.coupons || [];
                    })
                    .catch(() => {});
            },
            handleClaim(){
                const coupon = this.mainCoupon;
                if(!coupon || coupon.used || this.claiming) return;
                if(coupon.claimed){
                    this.$router.push('/cart');
                    return;
                }
                this.claiming = true;
                this.couponMsg = '';
                api('/api/coupons/' + encodeURIComponent(coupon.code) + '/claim', { method: 'POST' })
                    .then(result => {
                        this.claiming = false;
                        if(handleUnauthorized(result)) return;
                        if(result.ok){
                            this.couponMsg = '领取成功，已放入你的券包';
                            return this.loadCoupons();
                        }
                        this.couponMsg = result.data.message || '领取失败，请稍后再试';
                        // 已领取 / 已使用等状态冲突时刷新一下真实状态
                        if(result.status === 409) return this.loadCoupons();
                    })
                    .catch(() => {
                        this.claiming = false;
                        this.couponMsg = '网络异常，请稍后再试';
                    });
            },
            startAuto(){
                this.stopAuto();
                this.timer = setInterval(() => {
                    this.current = (this.current + 1) % this.slides.length;
                }, 4200);
            },
            stopAuto(){
                if(this.timer){
                    clearInterval(this.timer);
                    this.timer = null;
                }
            },
            prev(){
                this.current = (this.current - 1 + this.slides.length) % this.slides.length;
            },
            next(){
                this.current = (this.current + 1) % this.slides.length;
            },
            copyCode(code){
                const done = () => {
                    this.copied = code;
                    setTimeout(() => {
                        if(this.copied === code) this.copied = '';
                    }, 1600);
                };
                if(navigator.clipboard && navigator.clipboard.writeText){
                    navigator.clipboard.writeText(code).then(done).catch(() => this.copyFallback(code, done));
                }else{
                    this.copyFallback(code, done);
                }
            },
            copyFallback(code, done){
                const el = document.createElement('textarea');
                el.value = code;
                el.style.position = 'fixed';
                el.style.opacity = '0';
                document.body.appendChild(el);
                el.select();
                try { document.execCommand('copy'); done(); } catch (e) {}
                document.body.removeChild(el);
            }
        }
    };
</script>

<style scoped>
    .mall-home{
        max-width: 1240px;
        margin: 0 auto;
        padding: 18px 20px 48px;
    }

    /* ---------- 搜索区 ---------- */
    .mall-search-band{
        margin-bottom: 16px;
        padding: 20px 24px 14px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 18px;
        box-shadow: 0 2px 12px rgba(31, 42, 55, .03);
    }
    .mall-search-inner{
        display: flex;
        align-items: center;
        gap: 22px;
    }
    .mall-brand{
        display: flex;
        align-items: center;
        gap: 10px;
        flex: none;
    }
    .mall-logo{
        display: flex;
        align-items: center;
        justify-content: center;
        width: 42px;
        height: 42px;
        font-size: 21px;
        font-weight: 800;
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0, #57b0ff);
        border-radius: 12px;
        box-shadow: 0 6px 14px rgba(45, 140, 240, .26);
    }
    .mall-brand-text{
        display: flex;
        flex-direction: column;
        line-height: 1.25;
    }
    .mall-brand-text b{
        font-size: 19px;
        letter-spacing: 1px;
        color: #1f2a37;
    }
    .mall-brand-text small{
        font-size: 11.5px;
        color: #8b96a3;
        letter-spacing: .4px;
    }
    .mall-search-wrap{
        flex: 1;
        min-width: 0;
        position: relative;
        z-index: 30;
    }
    .mall-search{
        flex: 1;
        display: flex;
        align-items: center;
        min-width: 0;
        height: 44px;
        padding: 4px 4px 4px 18px;
        background: #f5f8fc;
        border: 1.5px solid #dbe8f8;
        border-radius: 999px;
        transition: border-color .18s, box-shadow .18s, background .18s;
    }
    .mall-search:focus-within{
        background: #fff;
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45, 140, 240, .1);
    }
    .mall-search input{
        flex: 1;
        min-width: 0;
        height: 100%;
        border: none;
        outline: none;
        background: transparent;
        font-size: 14px;
        color: #1f2a37;
        font-family: inherit;
    }
    .mall-search input::placeholder{
        color: #9aa6b3;
    }
    .mall-search button{
        flex: none;
        height: 34px;
        padding: 0 24px;
        border: none;
        border-radius: 999px;
        font-size: 14px;
        font-weight: 600;
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0, #4aa3ff);
        cursor: pointer;
        font-family: inherit;
        transition: box-shadow .18s, transform .18s;
    }
    .mall-search button:hover{
        transform: translateY(-1px);
        box-shadow: 0 6px 14px rgba(45, 140, 240, .3);
    }
    .mall-cart-btn{
        flex: none;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 42px;
        padding: 0 16px;
        font-size: 13.5px;
        color: #4a5a6a;
        background: #f7f9fc;
        border: 1px solid #e7edf5;
        border-radius: 999px;
        transition: color .18s, border-color .18s, background .18s;
    }
    .mall-cart-btn:hover{
        color: #2d8cf0;
        background: #eef6ff;
        border-color: #cde4fb;
    }
    .mall-cart-icon{
        font-size: 15px;
    }
    .mall-cart-num{
        min-width: 19px;
        height: 19px;
        line-height: 19px;
        padding: 0 5px;
        text-align: center;
        font-size: 11px;
        color: #fff;
        background: #ff5500;
        border-radius: 10px;
    }
    .mall-hotwords{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px 16px;
        margin-top: 11px;
        padding-left: 64px;
        font-size: 12.5px;
    }
    .mall-hotwords-label{
        color: #9aa6b3;
    }
    .mall-hotwords a{
        color: #6a7887;
        cursor: pointer;
        transition: color .18s;
    }
    .mall-hotwords a:hover{
        color: #2d8cf0;
    }

    /* ---------- 首屏三栏 ---------- */
    .mall-hero{
        display: grid;
        grid-template-columns: 188px minmax(0, 1fr) 276px;
        gap: 14px;
        align-items: stretch;
    }

    /* 左侧分类 */
    .mall-cats{
        padding: 12px 8px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
        box-shadow: 0 2px 10px rgba(31, 42, 55, .03);
    }
    .mall-cats-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 2px 10px 8px;
    }
    .mall-cats-head h3{
        font-size: 14px;
        color: #1f2a37;
    }
    .mall-cats-all{
        font-size: 11.5px;
        color: #9aa6b3;
        transition: color .18s;
    }
    .mall-cats-all:hover{
        color: #2d8cf0;
    }
    .mall-cat-link{
        display: flex;
        align-items: center;
        gap: 9px;
        height: 36px;
        padding: 0 10px;
        border-radius: 9px;
        font-size: 13px;
        color: #3d4b59;
        transition: background .16s, color .16s;
    }
    .mall-cat-link:hover{
        color: #2d8cf0;
        background: #f2f8ff;
    }
    .mall-cat-emoji{
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        font-size: 12px;
        border-radius: 7px;
    }
    .mall-cat-name{
        flex: 1;
        white-space: nowrap;
    }
    .mall-cat-count{
        font-size: 11px;
        color: #a6b0bc;
    }

    /* 轮播 */
    .mall-carousel{
        position: relative;
        overflow: hidden;
        border-radius: 18px;
        min-height: 372px;
        box-shadow: 0 8px 24px rgba(31, 42, 55, .06);
    }
    .mall-track{
        display: flex;
        height: 100%;
        transition: transform .5s cubic-bezier(.4, 0, .2, 1);
    }
    .mall-slide{
        position: relative;
        flex: 0 0 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 34px 40px 34px 42px;
        overflow: hidden;
    }
    .mall-slide.tone-blue{
        background: linear-gradient(120deg, #e7f2ff 0%, #f3f9ff 55%, #ffffff 100%);
    }
    .mall-slide.tone-indigo{
        background: linear-gradient(120deg, #eceeff 0%, #f5f3ff 55%, #ffffff 100%);
    }
    .mall-slide.tone-amber{
        background: linear-gradient(120deg, #fff1e2 0%, #fff8f0 55%, #ffffff 100%);
    }
    .mall-slide::before{
        content: '';
        position: absolute;
        right: -70px;
        bottom: -90px;
        width: 280px;
        height: 280px;
        border-radius: 50%;
        background: rgba(45, 140, 240, .06);
        pointer-events: none;
    }
    .mall-slide.tone-indigo::before{
        background: rgba(123, 97, 255, .07);
    }
    .mall-slide.tone-amber::before{
        background: rgba(255, 138, 61, .08);
    }
    .mall-slide-copy{
        position: relative;
        z-index: 1;
        flex: 1;
        min-width: 0;
    }
    .mall-slide-tag{
        display: inline-block;
        padding: 5px 12px;
        margin-bottom: 16px;
        font-size: 12px;
        letter-spacing: .5px;
        color: #2d8cf0;
        background: rgba(45, 140, 240, .1);
        border-radius: 999px;
    }
    .tone-indigo .mall-slide-tag{
        color: #6a52e8;
        background: rgba(123, 97, 255, .11);
    }
    .tone-amber .mall-slide-tag{
        color: #e8730c;
        background: rgba(255, 138, 61, .13);
    }
    .mall-slide h2{
        margin-bottom: 12px;
        font-size: 32px;
        line-height: 1.25;
        letter-spacing: .5px;
        color: #1f2a37;
    }
    .mall-slide p{
        max-width: 360px;
        margin-bottom: 24px;
        font-size: 13.5px;
        line-height: 1.75;
        color: #5c6b77;
    }
    .mall-slide-btn{
        display: inline-flex;
        align-items: center;
        height: 40px;
        padding: 0 22px;
        font-size: 13.5px;
        font-weight: 600;
        color: #fff;
        background: #2d8cf0;
        border-radius: 999px;
        box-shadow: 0 8px 18px rgba(45, 140, 240, .25);
        transition: transform .18s, box-shadow .18s, background .18s;
    }
    .tone-indigo .mall-slide-btn{
        background: #6a52e8;
        box-shadow: 0 8px 18px rgba(106, 82, 232, .25);
    }
    .tone-amber .mall-slide-btn{
        background: #ff7a1a;
        box-shadow: 0 8px 18px rgba(255, 122, 26, .25);
    }
    .mall-slide-btn:hover{
        transform: translateY(-2px);
    }
    .mall-slide-img{
        position: relative;
        z-index: 1;
        flex: none;
        width: 220px;
        height: 220px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #fff;
        border-radius: 20px;
        box-shadow: 0 14px 36px rgba(31, 42, 55, .1);
        transform: rotate(2deg);
    }
    .mall-slide-img img{
        max-width: 86%;
        max-height: 86%;
        object-fit: contain;
        border-radius: 12px;
    }
    .mall-arrow{
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        width: 34px;
        height: 34px;
        line-height: 30px;
        text-align: center;
        font-size: 22px;
        color: #5c6b77;
        background: rgba(255, 255, 255, .86);
        border: 1px solid #e7edf5;
        border-radius: 50%;
        cursor: pointer;
        opacity: 0;
        transition: opacity .2s, color .18s, box-shadow .18s;
        font-family: inherit;
    }
    .mall-carousel:hover .mall-arrow{
        opacity: 1;
    }
    .mall-arrow:hover{
        color: #2d8cf0;
        box-shadow: 0 4px 12px rgba(31, 42, 55, .12);
    }
    .mall-arrow.left{ left: 12px; }
    .mall-arrow.right{ right: 12px; }
    .mall-dots{
        position: absolute;
        left: 42px;
        bottom: 18px;
        display: flex;
        gap: 6px;
        z-index: 2;
    }
    .mall-dots span{
        width: 7px;
        height: 7px;
        border-radius: 4px;
        background: #c8d4e0;
        cursor: pointer;
        transition: width .25s, background .25s;
    }
    .mall-dots span.on{
        width: 20px;
        background: #2d8cf0;
    }

    /* 右侧栏 */
    .mall-side{
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 0;
    }
    .mall-coupon{
        padding: 14px 16px;
        border-radius: 16px;
        color: #fff;
        background: linear-gradient(135deg, #ff8a3d 0%, #ff6a1a 55%, #f2550e 100%);
        box-shadow: 0 8px 20px rgba(255, 106, 26, .22);
    }
    .mall-coupon-top{
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 8px;
        font-size: 13.5px;
        font-weight: 600;
    }
    .mall-coupon-top small{
        font-size: 11px;
        font-weight: 400;
        opacity: .85;
        padding: 2px 8px;
        border: 1px solid rgba(255, 255, 255, .45);
        border-radius: 999px;
    }
    .mall-coupon-value{
        display: flex;
        align-items: baseline;
        gap: 8px;
        margin-bottom: 9px;
    }
    .mall-coupon-value b{
        font-size: 34px;
        line-height: 1;
        letter-spacing: -.5px;
    }
    .mall-coupon-value b i{
        font-size: 16px;
        font-style: normal;
        margin-right: 1px;
    }
    .mall-coupon-value span{
        font-size: 12px;
        opacity: .9;
    }
    .mall-coupon-code{
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 6px 8px 6px 10px;
        margin-bottom: 10px;
        font-size: 11.5px;
        background: rgba(255, 255, 255, .16);
        border-radius: 9px;
    }
    .mall-coupon-code > span{
        opacity: .8;
    }
    .mall-coupon-code code{
        flex: 1;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: .8px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .mall-coupon-code button{
        flex: none;
        height: 24px;
        padding: 0 10px;
        font-size: 11.5px;
        color: #e85510;
        background: #fff;
        border: none;
        border-radius: 6px;
        cursor: pointer;
        font-family: inherit;
        transition: transform .15s;
    }
    .mall-coupon-code button:hover{
        transform: translateY(-1px);
    }
    .mall-coupon-go{
        display: block;
        text-align: center;
        height: 30px;
        line-height: 30px;
        font-size: 12.5px;
        font-weight: 600;
        color: #d94e08;
        background: rgba(255, 255, 255, .92);
        border-radius: 8px;
        transition: background .18s;
    }
    .mall-coupon-go:hover{
        background: #fff;
    }
    /* 领取按钮：替换原来的「去凑单」入口 */
    .mall-coupon-claim{
        display: block;
        width: 100%;
        height: 30px;
        line-height: 30px;
        padding: 0;
        font-size: 12.5px;
        font-weight: 700;
        font-family: inherit;
        color: #d94e08;
        background: #fff;
        border: none;
        border-radius: 8px;
        cursor: pointer;
        transition: transform .15s, box-shadow .15s, background .18s;
    }
    .mall-coupon-claim:hover{
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(120, 35, 0, .18);
    }
    .mall-coupon-claim.done{
        color: #e85510;
        background: rgba(255, 255, 255, .92);
    }
    .mall-coupon-claim.used{
        color: #fff;
        background: rgba(255, 255, 255, .22);
        cursor: not-allowed;
        transform: none;
        box-shadow: none;
    }
    .mall-coupon-claim:disabled{
        cursor: wait;
        opacity: .85;
    }
    .mall-coupon-more{
        display: block;
        margin-top: 7px;
        font-size: 11.5px;
        text-align: center;
        color: #fff;
        opacity: .88;
        transition: opacity .18s;
    }
    .mall-coupon-more:hover{
        opacity: 1;
        text-decoration: underline;
    }
    .mall-coupon-msg{
        margin-top: 6px;
        padding: 4px 8px;
        font-size: 11.5px;
        text-align: center;
        color: #fff;
        background: rgba(255, 255, 255, .18);
        border-radius: 6px;
    }
    .mall-top3{
        flex: 1;
        padding: 14px 14px 8px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
        box-shadow: 0 2px 10px rgba(31, 42, 55, .03);
        min-width: 0;
    }
    .mall-top3 h4{
        margin-bottom: 6px;
        padding-left: 4px;
        font-size: 13.5px;
        color: #1f2a37;
    }
    .mall-top3-item{
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 7px 4px;
        border-radius: 9px;
        transition: background .16s;
    }
    .mall-top3-item:hover{
        background: #f6f9fd;
    }
    .mall-top3-item i{
        flex: none;
        width: 18px;
        height: 18px;
        line-height: 18px;
        text-align: center;
        font-size: 11px;
        font-style: normal;
        font-weight: 700;
        color: #8b96a3;
        background: #eef2f7;
        border-radius: 6px;
    }
    .mall-top3-item i.no-0{ color: #fff; background: #ff6a1a; }
    .mall-top3-item i.no-1{ color: #fff; background: #ff9f43; }
    .mall-top3-item i.no-2{ color: #b37a2a; background: #ffe3bd; }
    .mall-top3-item img{
        flex: none;
        width: 38px;
        height: 38px;
        object-fit: contain;
        background: #f8fafc;
        border-radius: 8px;
    }
    .mall-top3-info{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .mall-top3-info b{
        font-size: 12px;
        font-weight: 500;
        color: #3d4b59;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .mall-top3-info span{
        font-size: 12.5px;
        font-weight: 700;
        color: #ff5500;
    }

    /* ---------- 快捷入口 ---------- */
    .mall-quick{
        display: grid;
        grid-template-columns: repeat(8, minmax(0, 1fr));
        gap: 10px;
        margin-top: 14px;
        padding: 14px 12px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
        box-shadow: 0 2px 10px rgba(31, 42, 55, .03);
    }
    .mall-quick-item{
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        padding: 8px 4px;
        border-radius: 12px;
        transition: background .16s, transform .16s;
    }
    .mall-quick-item:hover{
        background: #f6faff;
        transform: translateY(-2px);
    }
    .mall-quick-emoji{
        display: flex;
        align-items: center;
        justify-content: center;
        width: 42px;
        height: 42px;
        margin-bottom: 2px;
        font-size: 20px;
        border-radius: 13px;
    }
    .mall-quick-item b{
        font-size: 12.5px;
        font-weight: 500;
        color: #3d4b59;
        white-space: nowrap;
    }
    .mall-quick-item small{
        font-size: 11px;
        color: #a6b0bc;
    }

    /* ---------- 通用区块 ---------- */
    .mall-section{
        margin-top: 32px;
    }
    .mall-section-head{
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 16px;
        margin-bottom: 16px;
    }
    .mall-section-head h2{
        margin-bottom: 5px;
        font-size: 21px;
        color: #1f2a37;
    }
    .mall-section-head p{
        font-size: 13px;
        color: #8b96a3;
    }
    .mall-more{
        font-size: 13px;
        color: #2d8cf0;
        white-space: nowrap;
        transition: color .18s;
    }
    .mall-more:hover{
        color: #1a7ae0;
    }

    /* 店铺 */
    .mall-shops{
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 16px;
    }
    .mall-shop{
        padding: 18px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
        box-shadow: 0 2px 10px rgba(31, 42, 55, .03);
        transition: transform .18s, box-shadow .18s, border-color .18s;
    }
    .mall-shop:hover{
        transform: translateY(-3px);
        border-color: #d6e8fc;
        box-shadow: 0 12px 26px rgba(45, 140, 240, .1);
    }
    .mall-shop-head{
        display: flex;
        align-items: center;
        gap: 11px;
        margin-bottom: 14px;
    }
    .mall-shop-badge img{
        width: 100%;
        height: 100%;
        object-fit: cover;
        border-radius: inherit;
        display: block;
    }
    .mall-shop-badge{
        flex: none;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 42px;
        height: 42px;
        font-size: 18px;
        font-weight: 700;
        border-radius: 13px;
    }
    .mall-shop-badge.tone-0{ color: #2d8cf0; background: #eaf4ff; }
    .mall-shop-badge.tone-1{ color: #6a52e8; background: #f1edff; }
    .mall-shop-badge.tone-2{ color: #e8730c; background: #fff3e8; }
    .mall-shop-title{
        flex: 1;
        min-width: 0;
    }
    .mall-shop-title h3{
        margin-bottom: 3px;
        font-size: 15px;
        color: #1f2a37;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .mall-shop-title p{
        font-size: 12px;
        color: #8b96a3;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .mall-shop-go{
        flex: none;
        font-size: 12.5px;
        color: #2d8cf0;
    }
    .mall-shop-thumbs{
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
    }
    .mall-shop-thumbs img{
        display: block;
        width: 100%;
        aspect-ratio: 1 / 1;
        object-fit: contain;
        background: #f8fafc;
        border-radius: 10px;
    }

    /* 推荐流 */
    .mall-feed-head{
        align-items: center;
    }
    .mall-tabs{
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 4px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 999px;
    }
    .mall-tab{
        height: 32px;
        padding: 0 16px;
        font-size: 13px;
        color: #6a7887;
        background: transparent;
        border: none;
        border-radius: 999px;
        cursor: pointer;
        font-family: inherit;
        transition: color .18s, background .18s;
    }
    .mall-tab:hover{
        color: #2d8cf0;
    }
    .mall-tab.on{
        color: #fff;
        font-weight: 600;
        background: #2d8cf0;
    }
    .mall-feed-grid{
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 18px;
    }

    /* 服务承诺 */
    .mall-promise{
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 14px;
        margin-top: 36px;
        padding: 20px 22px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
    }
    .mall-promise-item{
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
    }
    .mall-promise-item > span{
        flex: none;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        font-size: 17px;
        background: #f4f8fd;
        border-radius: 10px;
    }
    .mall-promise-item div{
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .mall-promise-item b{
        font-size: 13px;
        color: #1f2a37;
    }
    .mall-promise-item small{
        font-size: 11.5px;
        color: #8b96a3;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    /* ---------- 响应式 ---------- */
    @media (max-width: 1080px){
        .mall-hero{
            grid-template-columns: minmax(0, 1fr) 260px;
        }
        .mall-cats{
            grid-column: 1 / -1;
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 4px;
            padding: 10px;
        }
        .mall-cats-head{
            grid-column: 1 / -1;
            padding: 2px 6px 6px;
        }
        .mall-carousel{
            min-height: 340px;
        }
        .mall-slide{
            padding: 28px 32px;
        }
        .mall-slide h2{
            font-size: 26px;
        }
        .mall-slide-img{
            width: 176px;
            height: 176px;
        }
        .mall-slide p{
            max-width: 280px;
        }
        .mall-feed-grid{
            grid-template-columns: repeat(3, minmax(0, 1fr));
        }
    }
    @media (max-width: 860px){
        .mall-search-inner{
            flex-wrap: wrap;
            gap: 12px;
        }
        .mall-search-wrap{
            order: 3;
            flex: 1 1 100%;
        }
        .mall-hotwords{
            padding-left: 0;
        }
        .mall-hero{
            grid-template-columns: 1fr;
        }
        .mall-side{
            flex-direction: row;
        }
        .mall-coupon{
            flex: 1;
            min-width: 0;
        }
        .mall-top3{
            display: none;
        }
        .mall-quick{
            grid-template-columns: repeat(4, minmax(0, 1fr));
        }
        .mall-shops{
            grid-template-columns: 1fr;
        }
        .mall-feed-grid{
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
        }
        .mall-promise{
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .mall-section-head{
            align-items: flex-start;
            flex-direction: column;
            gap: 10px;
        }
        .mall-feed-head{
            align-items: flex-start;
        }
    }
    @media (max-width: 560px){
        .mall-home{
            padding: 12px 12px 36px;
        }
        .mall-cats{
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .mall-carousel{
            min-height: 290px;
        }
        .mall-slide{
            padding: 22px 20px 34px;
        }
        .mall-slide h2{
            font-size: 22px;
        }
        .mall-slide-img{
            display: none;
        }
        .mall-dots{
            left: 20px;
            bottom: 14px;
        }
        .mall-quick{
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 4px;
            padding: 10px 6px;
        }
        .mall-quick-emoji{
            width: 36px;
            height: 36px;
            font-size: 17px;
        }
        .mall-promise{
            grid-template-columns: 1fr;
        }
        .mall-cart-label{
            display: none;
        }
    }

    /* ---------- 公告条 ---------- */
    .mall-notice{
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 12px;
        padding: 9px 16px;
        font-size: 13px;
        color: #8a5a00;
        background: linear-gradient(90deg, #fff8e6 0%, #fff3d6 100%);
        border: 1px solid #ffe2a8;
        border-radius: 12px;
    }
    .mall-notice-icon{
        flex: none;
        font-size: 14px;
    }
    .mall-notice-text{
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        line-height: 1.6;
    }
    .mall-notice-link{
        flex: none;
        font-size: 12.5px;
        font-weight: 600;
        color: #e85510;
    }
    .mall-notice-link:hover{
        text-decoration: underline;
    }

    /* ---------- 限时特惠 ---------- */
    .mall-flash{
        margin-top: 14px;
        padding: 16px 18px 18px;
        background: linear-gradient(135deg, #fff5f2 0%, #fffaf5 55%, #fffbeb 100%);
        border: 1px solid #ffe1d6;
        border-radius: 16px;
    }
    .mall-flash-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        margin-bottom: 12px;
    }
    .mall-flash-title{
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
    }
    .mall-flash-badge{
        padding: 4px 12px;
        font-size: 14px;
        font-weight: 700;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45 0%, #f5222d 100%);
        border-radius: 999px;
        box-shadow: 0 6px 14px rgba(245,34,45,.22);
    }
    .mall-flash-sub{
        font-size: 12.5px;
        color: #b45309;
    }
    .mall-flash-count{
        font-size: 12.5px;
        color: #8a5a00;
    }
    .mall-flash-count b{
        display: inline-block;
        min-width: 68px;
        margin-left: 4px;
        padding: 3px 8px;
        font-family: Consolas, Monaco, monospace;
        font-size: 13px;
        text-align: center;
        color: #fff;
        background: #1f2a37;
        border-radius: 6px;
        letter-spacing: .5px;
    }
    .mall-flash-grid{
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 12px;
    }
    .mall-flash-item{
        display: flex;
        flex-direction: column;
        padding: 10px;
        background: #fff;
        border: 1px solid #ffe7dc;
        border-radius: 12px;
        transition: transform .18s, box-shadow .18s;
    }
    .mall-flash-item:hover{
        transform: translateY(-3px);
        box-shadow: 0 10px 24px rgba(245,34,45,.12);
    }
    .mall-flash-thumb{
        position: relative;
        width: 100%;
        height: 0;
        padding-bottom: 100%;
        background: #fff;
        border-radius: 8px;
        overflow: hidden;
    }
    .mall-flash-thumb img{
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 8px;
        box-sizing: border-box;
    }
    .mall-flash-off{
        position: absolute;
        left: 6px;
        top: 6px;
        padding: 1px 6px;
        font-size: 11px;
        font-weight: 700;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45, #f5222d);
        border-radius: 999px;
    }
    .mall-flash-name{
        margin-top: 8px;
        font-size: 12.5px;
        line-height: 1.45;
        color: #3d4b59;
        overflow: hidden;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        min-height: 36px;
    }
    .mall-flash-price{
        display: flex;
        align-items: baseline;
        gap: 6px;
        margin-top: 4px;
    }
    .mall-flash-price b{
        font-size: 17px;
        font-weight: 700;
        color: #e4393c;
    }
    .mall-flash-price em{
        font-size: 11.5px;
        font-style: normal;
        color: #a8b2bd;
        text-decoration: line-through;
    }
    @media (max-width: 1080px){
        .mall-flash-grid{
            grid-template-columns: repeat(4, minmax(0, 1fr));
        }
    }
    @media (max-width: 780px){
        .mall-flash-grid{
            grid-template-columns: repeat(3, minmax(0, 1fr));
        }
    }
    @media (max-width: 560px){
        .mall-notice{ font-size: 12px; padding: 8px 12px; }
        .mall-notice-text{ white-space: normal; }
        .mall-flash{ padding: 12px; }
        .mall-flash-grid{ grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    }

    /* ---------- 骨架屏 ---------- */
    .mall-feed-skeleton-title{
        font-size: 20px;
        font-weight: 700;
        color: #1f2a37;
    }
    .mall-skeleton-card{
        padding: 0 0 14px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
        overflow: hidden;
    }
    .mall-sk-block,
    .mall-sk-line{
        background: linear-gradient(90deg, #eef2f7 25%, #f7f9fc 37%, #eef2f7 63%);
        background-size: 400% 100%;
        animation: mall-shimmer 1.3s ease infinite;
    }
    .mall-sk-thumb{
        width: 100%;
        height: 0;
        padding-bottom: 100%;
    }
    .mall-sk-line{
        height: 12px;
        margin: 12px 14px 0;
        border-radius: 6px;
    }
    .mall-sk-w80{ width: 68%; }
    .mall-sk-w50{ width: 42%; }
    @keyframes mall-shimmer{
        0%{ background-position: 100% 0; }
        100%{ background-position: -100% 0; }
    }
</style>
