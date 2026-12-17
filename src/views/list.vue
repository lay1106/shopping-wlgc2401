<template>
    <div class="shop-page">
        <!-- 顶部介绍 + 搜索 -->
        <div class="shop-hero">
            <div class="shop-hero-text">
                <router-link to="/home" class="shop-back">← 返回首页</router-link>
                <h1>精选好物</h1>
                <p v-if="loadedOnce">
                    共找到 <b>{{ total }}</b> 件商品
                    <template v-if="totalPages > 1"> · 第 {{ page }} / {{ totalPages }} 页</template>
                    <template v-if="keyword"> · 关键词「{{ keyword }}」</template>
                    <template v-if="activeCategoryName"> · 分类「{{ activeCategoryName }}」</template>
                </p>
                <p v-else>商品信息加载中，请稍候…</p>
            </div>
            <div class="shop-search-wrap">
                <SearchBox v-model="keyword"
                           placeholder="搜索商品名称、品牌、分类或店铺"
                           @search="handleSearchSubmit"></SearchBox>
            </div>
        </div>

        <!-- 加载态：骨架屏卡片 -->
        <div class="list-skeleton" v-if="loading && !loadedOnce">
            <div class="list-skeleton-card" v-for="n in 8" :key="'lsk-' + n">
                <div class="lsk-block lsk-thumb"></div>
                <div class="lsk-line lsk-w80"></div>
                <div class="lsk-line lsk-w50"></div>
                <div class="lsk-line lsk-w35"></div>
            </div>
        </div>

        <div v-else>
            <!-- 筛选 + 排序（全部由服务端执行：/api/products?keyword=&categoryId=&shop=&brand=&color=&minPrice=&maxPrice=&sort=&page=&pageSize=） -->
            <div class="list-control">
                <div class="filter-row filter-row-cat" v-if="categories.length">
                    <span class="filter-label">分类</span>
                    <div class="filter-items">
                        <span class="filter-item" :class="{ on: filterCategory === 0 }"
                              @click="handleFilterCategory(0)">全部</span>
                        <span class="filter-item" v-for="c in categories" :key="'cat-' + c.id"
                              :class="{ on: activeTopId === c.id }"
                              @click="handleFilterCategory(c.id)">
                            {{ c.icon }} {{ c.name }}
                            <em class="filter-count">{{ c.productCount }}</em>
                        </span>
                    </div>
                </div>
                <div class="filter-row filter-subcat" v-if="activeTopCategory && activeTopCategory.children && activeTopCategory.children.length">
                    <span class="filter-label">{{ activeTopCategory.name }}</span>
                    <div class="filter-items">
                        <span class="filter-item" :class="{ on: filterCategory === activeTopCategory.id }"
                              @click="handleFilterCategory(activeTopCategory.id)">全部{{ activeTopCategory.name }}</span>
                        <span class="filter-item" v-for="c in activeTopCategory.children" :key="'sub-' + c.id"
                              :class="{ on: filterCategory === c.id }"
                              @click="handleFilterCategory(c.id)">
                            {{ c.icon }} {{ c.name }}
                            <em class="filter-count">{{ c.productCount }}</em>
                        </span>
                    </div>
                </div>
                <div class="filter-row" v-if="shops.length">
                    <span class="filter-label">店铺</span>
                    <div class="filter-items">
                        <span class="filter-item" :class="{ on: filterShop === '' }"
                              @click="handleFilterShop('')">全部</span>
                        <span class="filter-item" v-for="item in shops" :key="'s-' + item"
                              :class="{ on: item === filterShop }"
                              @click="handleFilterShop(item)">{{ item }}</span>
                    </div>
                </div>
                <div class="filter-row">
                    <span class="filter-label">品牌</span>
                    <div class="filter-items">
                        <span class="filter-item" :class="{ on: filterBrand === '' }"
                              @click="handleFilterBrand('')">全部</span>
                        <span class="filter-item" v-for="item in brands" :key="'b-' + item"
                              :class="{ on: item === filterBrand }"
                              @click="handleFilterBrand(item)">{{ item }}</span>
                    </div>
                </div>
                <div class="filter-row">
                    <span class="filter-label">颜色</span>
                    <div class="filter-items">
                        <span class="filter-item" :class="{ on: filterColor === '' }"
                              @click="handleFilterColor('')">全部</span>
                        <span class="filter-item" v-for="item in colors" :key="'c-' + item"
                              :class="{ on: item === filterColor }"
                              @click="handleFilterColor(item)">{{ item }}</span>
                    </div>
                </div>
                <div class="filter-row">
                    <span class="filter-label">价格</span>
                    <div class="filter-items price-items">
                        <span class="filter-item" v-for="p in pricePresets" :key="p.label"
                              :class="{ on: isPresetOn(p) }"
                              @click="applyPricePreset(p)">{{ p.label }}</span>
                        <span class="price-range">
                            <input type="number" min="0" v-model="minPrice" placeholder="最低价" @keyup.enter="applyCustomPrice">
                            <i>—</i>
                            <input type="number" min="0" v-model="maxPrice" placeholder="最高价" @keyup.enter="applyCustomPrice">
                            <em>元</em>
                        </span>
                        <span class="filter-item price-apply" @click="applyCustomPrice">确定</span>
                    </div>
                </div>
                <div class="filter-row filter-row-order">
                    <span class="filter-label">排序</span>
                    <div class="filter-items">
                        <span class="filter-item" :class="{ on: order === '' }"
                              @click="handleOrderDefault">默认</span>
                        <span class="filter-item" :class="{ on: order === 'sales' }"
                              @click="handleOrderSales">
                            销量
                            <template v-if="order === 'sales'">↓</template>
                        </span>
                        <span class="filter-item" :class="{ on: order.indexOf('cost') > -1 }"
                              @click="handleOrderCost">
                            价格
                            <template v-if="order === 'cost-desc'">↓</template>
                            <template v-if="order === 'cost-asc'">↑</template>
                        </span>
                    </div>
                    <span class="filter-reset" v-if="hasFilter" @click="resetFilter">清空筛选</span>
                </div>
            </div>

            <!-- 商品网格 -->
            <div class="list-grid" v-if="products.length" :class="{ dim: loading }">
                <Product v-for="item in products" :info="item"
                         :keyword="keyword.trim()" :key="item.id"></Product>
            </div>

            <!-- 空状态 -->
            <div class="product-not-found" v-if="loadedOnce && !loading && !products.length">
                <div class="not-found-icon">🔍</div>
                <p>{{ hasFilter ? '没有找到符合条件的商品' : '暂无在售商品' }}</p>
                <span class="not-found-btn" v-if="hasFilter" @click="resetFilter">清空筛选条件</span>
            </div>

            <!-- 分页（服务端分页，每页 12 件） -->
            <div class="list-pager" v-if="totalPages > 1">
                <span class="pager-btn" :class="{ disabled: page <= 1 || loading }" @click="goPage(page - 1)">上一页</span>
                <template v-for="(p, idx) in pageItems">
                    <span v-if="p === '...'" :key="'gap-' + idx" class="pager-gap">…</span>
                    <span v-else :key="'p-' + p" class="pager-num"
                          :class="{ on: p === page, disabled: loading }"
                          @click="goPage(p)">{{ p }}</span>
                </template>
                <span class="pager-btn" :class="{ disabled: page >= totalPages || loading }" @click="goPage(page + 1)">下一页</span>
                <span class="pager-info">第 {{ page }} / {{ totalPages }} 页 · 共 {{ total }} 件</span>
            </div>
        </div>
    </div>
</template>

<script>
    //导入商品简介组件与搜索框组件
    import Product from '../components/product.vue';
    import SearchBox from '../components/search-box.vue';
    import { api, handleUnauthorized } from '../api';

    export default {
        components: {Product, SearchBox},
        data(){
            return {
                //搜索关键词
                keyword: '',
                //分类（0 表示全部分类；可以是顶级分类 id 或二级分类 id）
                filterCategory: 0,
                //店铺过滤
                filterShop: '',
                //品牌过滤
                filterBrand: '',
                //颜色过滤
                filterColor: '',
                //价格区间（留空表示不限）
                minPrice: '',
                maxPrice: '',
                pricePresets: [
                    { label: '¥100 以下', min: 0, max: 100 },
                    { label: '¥100-200', min: 100, max: 200 },
                    { label: '¥200-300', min: 200, max: 300 },
                    { label: '¥300 以上', min: 300, max: '' }
                ],
                //排序依据：'' 默认 / sales 销量 / cost-desc 价格降序 / cost-asc 价格升序
                order: '',
                //分类树（来自 /api/categories）
                categories: [],
                //服务端分页返回
                products: [],
                total: 0,
                page: 1,
                pageSize: 12,
                totalPages: 1,
                loading: false,
                loadedOnce: false,
                pageTip: '',
                requestSeq: 0
            }
        },
        computed: {
            shops(){
                return this.$store.getters.shops;
            },
            brands(){
                return this.$store.getters.brands;
            },
            colors(){
                return this.$store.getters.colors;
            },
            //当前高亮的一级分类（选中子分类时也高亮其父分类）
            activeTopId(){
                if(!this.filterCategory) return 0;
                const top = this.categories.find(c => c.id === this.filterCategory);
                if(top) return top.id;
                const parent = this.categories.find(c => (c.children || []).some(ch => ch.id === this.filterCategory));
                return parent ? parent.id : 0;
            },
            activeTopCategory(){
                return this.categories.find(c => c.id === this.activeTopId) || null;
            },
            activeCategoryName(){
                if(!this.filterCategory) return '';
                for(const top of this.categories){
                    if(top.id === this.filterCategory) return top.name;
                    const child = (top.children || []).find(c => c.id === this.filterCategory);
                    if(child) return top.name + ' / ' + child.name;
                }
                return '';
            },
            hasFilter(){
                return !!(this.filterCategory || this.filterShop || this.filterBrand || this.filterColor
                    || this.keyword || this.order || this.minPrice !== '' || this.maxPrice !== '');
            },
            //分页页码（超过 7 页时用省略号）
            pageItems(){
                const total = this.totalPages;
                const cur = this.page;
                if(total <= 7){
                    return Array.from({ length: total }, (_, i) => i + 1);
                }
                const items = [1];
                const start = Math.max(2, cur - 1);
                const end = Math.min(total - 1, cur + 1);
                if(start > 2) items.push('...');
                for(let i = start; i <= end; i++) items.push(i);
                if(end < total - 1) items.push('...');
                items.push(total);
                return items;
            }
        },
        created(){
            //筛选选项（店铺 / 品牌 / 颜色）依赖全量商品
            if(!this.$store.state.productLoaded){
                this.$store.dispatch('getProductList');
            }
            this.loadCategories();
        },
        mounted(){
            this.applyQueryToState();
            this.fetchProducts();
        },
        watch: {
            //首页分类 / 搜索 / 浏览器前进后退时同步筛选条件并重新请求服务端
            '$route.query'(){
                this.applyQueryToState();
                this.fetchProducts();
            },
            //全量商品轮询刷新库存后，列表页同步刷新当前页库存
            '$store.state.stockUpdatedAt'(){
                if(this.loadedOnce) this.fetchProducts(true);
            }
        },
        methods: {
            loadCategories(){
                api('/api/categories').then(result => {
                    if(result.ok) this.categories = result.data.categories || [];
                }).catch(() => {});
            },
            //把地址栏参数解析到筛选条件
            applyQueryToState(){
                const q = this.$route.query || {};
                const str = (v) => (typeof v === 'string' ? v : '');
                this.keyword = str(q.keyword).trim();
                this.filterCategory = Number(q.category) || 0;
                this.filterShop = str(q.shop);
                this.filterBrand = str(q.brand);
                this.filterColor = str(q.color);
                this.minPrice = str(q.min);
                this.maxPrice = str(q.max);
                this.page = Math.max(1, parseInt(q.page, 10) || 1);
                const sort = str(q.sort);
                if(sort === 'sales') this.order = 'sales';
                else if(sort === 'price-desc' || sort === 'cost-desc') this.order = 'cost-desc';
                else if(sort === 'price-asc' || sort === 'cost-asc') this.order = 'cost-asc';
                else this.order = '';
            },
            //根据当前筛选条件拼出地址栏 query
            buildQuery(){
                const q = {};
                if(this.keyword.trim()) q.keyword = this.keyword.trim();
                if(this.filterCategory) q.category = String(this.filterCategory);
                if(this.filterShop) q.shop = this.filterShop;
                if(this.filterBrand) q.brand = this.filterBrand;
                if(this.filterColor) q.color = this.filterColor;
                if(this.minPrice !== '') q.min = String(this.minPrice);
                if(this.maxPrice !== '') q.max = String(this.maxPrice);
                if(this.order) q.sort = this.order === 'cost-desc' ? 'price-desc' : (this.order === 'cost-asc' ? 'price-asc' : this.order);
                if(this.page > 1) q.page = String(this.page);
                return q;
            },
            //筛选条件变化后同步地址栏（未变化时直接请求）
            navigate(resetPage){
                if(resetPage) this.page = 1;
                const next = this.buildQuery();
                const cur = this.$route.query || {};
                const same = Object.keys(cur).length === Object.keys(next).length
                    && Object.keys(next).every(k => String(cur[k]) === String(next[k]));
                if(same){
                    this.fetchProducts();
                    return;
                }
                const nav = this.$router.replace({ path: '/list', query: next });
                if(nav && typeof nav.catch === 'function') nav.catch(() => {});
            },
            //请求服务端商品接口（搜索 / 筛选 / 排序 / 分页都在服务端完成）
            fetchProducts(silent){
                const seq = ++this.requestSeq;
                if(!silent) this.loading = true;
                const params = new URLSearchParams();
                params.set('page', String(this.page));
                params.set('pageSize', String(this.pageSize));
                if(this.keyword.trim()) params.set('keyword', this.keyword.trim());
                if(this.filterCategory) params.set('categoryId', String(this.filterCategory));
                if(this.filterShop) params.set('shop', this.filterShop);
                if(this.filterBrand) params.set('brand', this.filterBrand);
                if(this.filterColor) params.set('color', this.filterColor);
                if(this.minPrice !== '') params.set('minPrice', String(this.minPrice));
                if(this.maxPrice !== '') params.set('maxPrice', String(this.maxPrice));
                if(this.order) params.set('sort', this.order === 'cost-desc' ? 'price-desc' : (this.order === 'cost-asc' ? 'price-asc' : this.order));
                api('/api/products?' + params.toString()).then(result => {
                    if(seq !== this.requestSeq) return;
                    this.loading = false;
                    this.loadedOnce = true;
                    if(!result.ok){
                        this.pageTip = result.data.message || '商品加载失败';
                        return;
                    }
                    const data = result.data || {};
                    this.products = data.products || [];
                    this.total = Number(data.total) || 0;
                    this.page = Number(data.page) || 1;
                    this.totalPages = Number(data.totalPages) || 1;
                    if(data.pageSize) this.pageSize = Number(data.pageSize) || 12;
                    this.$store.commit('setStockMeta', data);
                }).catch(() => {
                    if(seq !== this.requestSeq) return;
                    this.loading = false;
                    this.loadedOnce = true;
                    this.pageTip = '网络异常，请稍后重试';
                });
            },
            goPage(n){
                if(this.loading) return;
                const target = Math.min(Math.max(1, Number(n) || 1), this.totalPages || 1);
                if(target === this.page) return;
                this.page = target;
                this.navigate(false);
                //滚动回商品列表顶部
                if(typeof window !== 'undefined'){
                    const el = document.querySelector('.list-control');
                    if(el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            },
            handleFilterCategory(id){
                const num = Number(id) || 0;
                this.filterCategory = this.filterCategory === num ? 0 : num;
                this.navigate(true);
            },
            //店铺筛选（再次点击取消）
            handleFilterShop(shop){
                this.filterShop = this.filterShop === shop ? '' : shop;
                this.navigate(true);
            },
            //品牌筛选（再次点击取消）
            handleFilterBrand(brand){
                this.filterBrand = this.filterBrand === brand ? '' : brand;
                this.navigate(true);
            },
            //颜色筛选（再次点击取消）
            handleFilterColor(color){
                this.filterColor = this.filterColor === color ? '' : color;
                this.navigate(true);
            },
            //价格快捷区间（再次点击取消）
            isPresetOn(p){
                return String(this.minPrice) === String(p.min) && String(this.maxPrice) === String(p.max);
            },
            applyPricePreset(p){
                if(this.isPresetOn(p)){
                    this.minPrice = '';
                    this.maxPrice = '';
                }else{
                    this.minPrice = String(p.min);
                    this.maxPrice = p.max === '' ? '' : String(p.max);
                }
                this.navigate(true);
            },
            applyCustomPrice(){
                // 输入非法或负数时置空，避免请求出错
                if(this.minPrice !== '' && !(Number(this.minPrice) >= 0)) this.minPrice = '';
                if(this.maxPrice !== '' && !(Number(this.maxPrice) >= 0)) this.maxPrice = '';
                if(this.minPrice !== '' && this.maxPrice !== '' && Number(this.minPrice) > Number(this.maxPrice)){
                    const tmp = this.minPrice;
                    this.minPrice = this.maxPrice;
                    this.maxPrice = tmp;
                }
                this.navigate(true);
            },
            //回车 / 点击搜索建议后把关键词同步到地址栏
            handleSearchSubmit(word){
                const kw = String(word === undefined ? this.keyword : word).trim();
                this.keyword = kw;
                this.navigate(true);
            },
            handleOrderDefault(){
                this.order = '';
                this.navigate(true);
            },
            handleOrderSales(){
                this.order = 'sales';
                this.navigate(true);
            },
            handleOrderCost(){
                //当点击升序时将箭头更新↑，降序设置为↓
                if(this.order === 'cost-desc'){
                    this.order = 'cost-asc';
                }else{
                    this.order = 'cost-desc';
                }
                this.navigate(true);
            },
            resetFilter(){
                this.keyword = '';
                this.filterCategory = 0;
                this.filterShop = '';
                this.filterBrand = '';
                this.filterColor = '';
                this.minPrice = '';
                this.maxPrice = '';
                this.order = '';
                this.page = 1;
                if(Object.keys(this.$route.query || {}).length){
                    const nav = this.$router.replace({ path: '/list' });
                    if(nav && typeof nav.catch === 'function') nav.catch(() => {});
                }else{
                    this.fetchProducts();
                }
            }
        }
    }
</script>

<style scoped>
    .shop-page{
        max-width: 1240px;
        margin: 0 auto;
        padding: 22px 20px 48px;
    }
    /* 顶部介绍 */
    .shop-hero{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 20px;
        margin-bottom: 16px;
        flex-wrap: wrap;
    }
    .shop-back{
        display: inline-block;
        margin-bottom: 8px;
        font-size: 13px;
        color: #8b96a3;
        transition: color .18s;
    }
    .shop-back:hover{
        color: #2d8cf0;
    }
    .shop-hero-text h1{
        font-size: 24px;
        font-weight: 700;
        color: #1f2a37;
        letter-spacing: .5px;
    }
    .shop-hero-text p{
        margin-top: 6px;
        font-size: 13px;
        color: #8b96a3;
    }
    .shop-hero-text p b{
        color: #2d8cf0;
    }
    /* 搜索框容器（下拉面板需要相对定位） */
    .shop-search-wrap{
        position: relative;
        z-index: 30;
        width: 340px;
        max-width: 100%;
    }
    /* 价格区间 */
    .price-items{
        align-items: center;
    }
    .price-range{
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: 4px;
        padding: 2px 10px;
        height: 28px;
        background: #fff;
        border: 1px solid #e5eaf1;
        border-radius: 999px;
        transition: border-color .18s, box-shadow .18s;
    }
    .price-range:focus-within{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.1);
    }
    .price-range input{
        width: 58px;
        height: 22px;
        padding: 0;
        font-size: 12.5px;
        font-family: inherit;
        color: #1f2a37;
        text-align: center;
        background: transparent;
        border: none;
        outline: none;
        -moz-appearance: textfield;
    }
    .price-range input::-webkit-outer-spin-button,
    .price-range input::-webkit-inner-spin-button{
        -webkit-appearance: none;
        margin: 0;
    }
    .price-range input::placeholder{
        color: #b4bdc7;
    }
    .price-range i{
        font-style: normal;
        color: #c3ccd6;
    }
    .price-range em{
        font-style: normal;
        font-size: 12px;
        color: #8b96a3;
    }
    .price-apply{
        background: #eef6ff;
        color: #2d8cf0;
    }
    /* 筛选面板 */
    .list-control{
        margin-bottom: 18px;
        padding: 6px 18px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
        box-shadow: 0 2px 10px rgba(31,42,55,.03);
    }
    .filter-row{
        display: flex;
        align-items: flex-start;
        padding: 9px 0;
        border-bottom: 1px dashed #eef1f5;
    }
    .filter-row:last-child{
        border-bottom: none;
    }
    .filter-subcat{
        margin: -2px 0 0;
        padding: 8px 0 8px 8px;
        background: #fafcff;
        border-radius: 10px;
    }
    .filter-label{
        flex: none;
        width: 44px;
        margin-top: 4px;
        font-size: 13px;
        color: #8b96a3;
    }
    .filter-items{
        flex: 1;
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }
    .filter-item{
        padding: 4px 12px;
        font-size: 12.5px;
        line-height: 18px;
        color: #4a5a6a;
        background: #f7f9fc;
        border: 1px solid transparent;
        border-radius: 999px;
        cursor: pointer;
        user-select: none;
        transition: all .16s;
    }
    .filter-count{
        margin-left: 3px;
        font-style: normal;
        font-size: 11px;
        color: #9aa5b1;
    }
    .filter-item.on .filter-count{
        color: rgba(255,255,255,.8);
    }
    .filter-item:hover{
        color: #2d8cf0;
        background: #eef6ff;
    }
    .filter-item.on{
        color: #fff;
        font-weight: 600;
        background: #2d8cf0;
        border-color: #2d8cf0;
        box-shadow: 0 4px 10px rgba(45,140,240,.25);
    }
    .filter-reset{
        flex: none;
        margin-left: 12px;
        padding: 4px 0;
        font-size: 12px;
        color: #2d8cf0;
        cursor: pointer;
        white-space: nowrap;
    }
    .filter-reset:hover{
        text-decoration: underline;
    }
    /* 商品网格：4 列自适应 */
    .list-grid{
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 18px;
        transition: opacity .16s;
    }
    .list-grid.dim{
        opacity: .55;
        pointer-events: none;
    }
    /* 分页 */
    .list-pager{
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 26px;
    }
    .pager-btn,
    .pager-num{
        min-width: 34px;
        height: 34px;
        line-height: 32px;
        padding: 0 12px;
        font-size: 13px;
        text-align: center;
        color: #4a5a6a;
        background: #fff;
        border: 1px solid #e5eaf1;
        border-radius: 9px;
        cursor: pointer;
        user-select: none;
        box-sizing: border-box;
        transition: all .16s;
    }
    .pager-num{
        padding: 0 6px;
    }
    .pager-btn:hover,
    .pager-num:hover{
        color: #2d8cf0;
        border-color: #bcdcff;
    }
    .pager-num.on{
        color: #fff;
        font-weight: 600;
        background: #2d8cf0;
        border-color: #2d8cf0;
        box-shadow: 0 4px 10px rgba(45,140,240,.24);
    }
    .pager-btn.disabled,
    .pager-num.disabled{
        color: #c3ccd6;
        background: #f7f9fc;
        border-color: #eef1f5;
        cursor: not-allowed;
        box-shadow: none;
    }
    .pager-gap{
        color: #b4bdc7;
        padding: 0 2px;
    }
    .pager-info{
        width: 100%;
        margin-top: 4px;
        font-size: 12px;
        text-align: center;
        color: #9aa5b1;
    }
    @media (max-width: 1080px){
        .list-grid{
            grid-template-columns: repeat(3, minmax(0, 1fr));
        }
    }
    @media (max-width: 780px){
        .list-grid{
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
        }
        .shop-hero-text h1{
            font-size: 20px;
        }
        .list-control{
            padding: 4px 12px;
        }
        .filter-label{
            width: 38px;
            font-size: 12px;
        }
    }
    /* 加载中：骨架屏 */
    .list-skeleton{
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 18px;
    }
    .list-skeleton-card{
        padding: 0 0 16px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
        overflow: hidden;
    }
    .lsk-block,
    .lsk-line{
        background: linear-gradient(90deg, #eef2f7 25%, #f7f9fc 37%, #eef2f7 63%);
        background-size: 400% 100%;
        animation: shop-shimmer 1.3s ease infinite;
    }
    .lsk-thumb{
        width: 100%;
        height: 0;
        padding-bottom: 100%;
    }
    .lsk-line{
        height: 12px;
        margin: 12px 14px 0;
        border-radius: 6px;
    }
    .lsk-w80{ width: 68%; }
    .lsk-w50{ width: 42%; }
    .lsk-w35{ width: 30%; margin-top: 8px; }
    @keyframes shop-shimmer{
        0%{ background-position: 100% 0; }
        100%{ background-position: -100% 0; }
    }
    @media (max-width: 1080px){
        .list-skeleton{
            grid-template-columns: repeat(3, minmax(0, 1fr));
        }
    }
    @media (max-width: 780px){
        .list-skeleton{
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
        }
    }
    /* 空状态 */
    .product-not-found{
        padding: 70px 32px;
        text-align: center;
        background: #fff;
        border: 1px dashed #e2e8f0;
        border-radius: 14px;
        color: #8b96a3;
        font-size: 14px;
    }
    .not-found-icon{
        margin-bottom: 10px;
        font-size: 30px;
    }
    .not-found-btn{
        display: inline-block;
        margin-top: 16px;
        padding: 8px 22px;
        font-size: 13px;
        color: #2d8cf0;
        background: #eff6ff;
        border: 1px solid #d6e8fd;
        border-radius: 999px;
        cursor: pointer;
    }
    .not-found-btn:hover{
        color: #fff;
        background: #2d8cf0;
        border-color: #2d8cf0;
    }
</style>
