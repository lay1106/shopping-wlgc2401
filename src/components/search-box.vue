<template>
    <div class="search-box" :class="variant">
        <form class="search-form" @submit.prevent="submit()">
            <svg class="search-icon" viewBox="0 0 24 24" width="16" height="16" fill="none"
                 stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <circle cx="11" cy="11" r="6.5"></circle>
                <path d="M20 20l-4.2-4.2"></path>
            </svg>
            <input ref="input"
                   type="text"
                   maxlength="40"
                   :value="keyword"
                   :placeholder="placeholder"
                   autocomplete="off"
                   @input="onInput"
                   @focus="onFocus"
                   @blur="onBlur">
            <span class="search-clear" v-if="keyword" @mousedown.prevent="clear" @click.stop="clear">×</span>
            <button class="search-submit" type="submit">搜索</button>
        </form>

        <!-- 联想 / 历史下拉 -->
        <div class="search-panel" v-if="showPanel">
            <!-- 未输入：搜索历史 -->
            <template v-if="!keyword.trim()">
                <div class="search-panel-head">
                    <span>搜索历史</span>
                    <a @mousedown.prevent="clearHistory">清空历史</a>
                </div>
                <div class="search-history">
                    <span class="search-history-item" v-for="h in history" :key="h">
                        <b @mousedown.prevent="submit(h)">{{ h }}</b>
                        <i @mousedown.prevent.stop="removeHistory(h)">×</i>
                    </span>
                </div>
            </template>

            <!-- 输入中：搜索建议 + 商品快捷结果 -->
            <template v-else>
                <div class="search-suggest-row" @mousedown.prevent="submit()">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none"
                         stroke="currentColor" stroke-width="2" stroke-linecap="round">
                        <circle cx="11" cy="11" r="6.5"></circle>
                        <path d="M20 20l-4.2-4.2"></path>
                    </svg>
                    <span>搜索 “<em>{{ keyword.trim() }}</em>”</span>
                </div>

                <template v-if="suggest.keywords.length">
                    <div class="search-panel-head"><span>相关搜索</span></div>
                    <div class="search-suggest-row" v-for="s in suggest.keywords" :key="s.type + s.text"
                         @mousedown.prevent="submit(s.text)">
                        <span class="suggest-tag">{{ s.type }}</span>
                        <span v-html="highlight(s.text)"></span>
                    </div>
                </template>

                <template v-if="suggest.products.length">
                    <div class="search-panel-head">
                        <span>商品</span>
                        <span>{{ productTotal }} 件相关</span>
                    </div>
                    <div class="search-product-row" v-for="p in suggest.products" :key="p.id"
                         @mousedown.prevent="chooseProduct(p)">
                        <img :src="p.image" :alt="p.name">
                        <div>
                            <b v-html="highlight(p.name)"></b>
                            <small>{{ p.shopName }} · <em>¥{{ p.cost }}</em></small>
                        </div>
                    </div>
                </template>

                <div class="search-empty" v-if="!suggest.keywords.length && !suggest.products.length">
                    没有找到相关商品，按回车搜索全部
                </div>
            </template>
        </div>
    </div>
</template>

<script>
    export default {
        name: 'search-box',
        props: {
            value: {
                type: String,
                default: ''
            },
            placeholder: {
                type: String,
                default: '搜索商品名称、品牌或店铺'
            },
            // default 列表页 / home 首页
            variant: {
                type: String,
                default: 'default'
            }
        },
        data(){
            return {
                keyword: this.value || '',
                focused: false,
                history: [],
                blurTimer: null
            }
        },
        computed: {
            historyKey(){
                return 'searchHistory:' + (this.$store.state.username || 'guest');
            },
            products(){
                return this.$store.state.productList || [];
            },
            // 联想：匹配到的品牌 / 店铺（相关搜索），以及名称/品牌/店铺命中的商品
            suggest(){
                const kw = this.keyword.trim().toLowerCase();
                if(!kw) return { keywords: [], products: [] };
                const brands = [];
                const shops = [];
                const matched = [];
                this.products.forEach(p => {
                    const name = (p.name || '').toLowerCase();
                    const brand = p.brand || '';
                    const shop = p.shopName || '';
                    if(brand && brand.toLowerCase().indexOf(kw) > -1 && brands.indexOf(brand) < 0){
                        brands.push(brand);
                    }
                    if(shop && shop.toLowerCase().indexOf(kw) > -1 && shops.indexOf(shop) < 0){
                        shops.push(shop);
                    }
                    if(name.indexOf(kw) > -1
                        || brand.toLowerCase().indexOf(kw) > -1
                        || shop.toLowerCase().indexOf(kw) > -1){
                        matched.push(p);
                    }
                });
                const keywords = [];
                brands.slice(0, 3).forEach(b => keywords.push({ type: '品牌', text: b }));
                shops.slice(0, 2).forEach(s => keywords.push({ type: '店铺', text: s }));
                return { keywords: keywords, products: matched.slice(0, 6) };
            },
            productTotal(){
                const kw = this.keyword.trim().toLowerCase();
                if(!kw) return 0;
                return this.products.filter(p =>
                    (p.name || '').toLowerCase().indexOf(kw) > -1 ||
                    (p.brand || '').toLowerCase().indexOf(kw) > -1 ||
                    (p.shopName || '').toLowerCase().indexOf(kw) > -1
                ).length;
            },
            showPanel(){
                if(!this.focused) return false;
                if(this.keyword.trim()) return true;
                return this.history.length > 0;
            }
        },
        watch: {
            // 父组件（如列表页 URL 参数变化）回填关键词
            value(val){
                if((val || '') !== this.keyword){
                    this.keyword = val || '';
                }
            }
        },
        methods: {
            loadHistory(){
                try{
                    const raw = JSON.parse(window.localStorage.getItem(this.historyKey) || '[]');
                    this.history = Array.isArray(raw) ? raw.slice(0, 8) : [];
                }catch (e){
                    this.history = [];
                }
            },
            saveHistory(kw){
                const word = String(kw || '').trim();
                if(!word) return;
                const list = this.history.filter(item => item !== word);
                list.unshift(word);
                this.history = list.slice(0, 8);
                try{
                    window.localStorage.setItem(this.historyKey, JSON.stringify(this.history));
                }catch (e){}
            },
            removeHistory(word){
                this.history = this.history.filter(item => item !== word);
                try{
                    window.localStorage.setItem(this.historyKey, JSON.stringify(this.history));
                }catch (e){}
                if(!this.history.length) this.focused = false;
            },
            clearHistory(){
                this.history = [];
                try{
                    window.localStorage.removeItem(this.historyKey);
                }catch (e){}
                this.focused = false;
            },
            onInput(e){
                this.keyword = e.target.value;
                this.$emit('input', this.keyword);
            },
            onFocus(){
                if(this.blurTimer){
                    clearTimeout(this.blurTimer);
                    this.blurTimer = null;
                }
                this.loadHistory();
                this.focused = true;
            },
            onBlur(){
                // 延迟收起，保证下拉项的点击事件能先触发
                if(this.blurTimer) clearTimeout(this.blurTimer);
                this.blurTimer = setTimeout(() => {
                    this.focused = false;
                    this.blurTimer = null;
                }, 160);
            },
            clear(){
                this.keyword = '';
                this.$emit('input', '');
                if(this.$refs.input) this.$refs.input.focus();
            },
            submit(text){
                const word = String(text === undefined ? this.keyword : text).trim();
                if(!word) return;
                this.keyword = word;
                this.saveHistory(word);
                this.$emit('input', word);
                this.$emit('search', word);
                this.focused = false;
                if(this.$refs.input) this.$refs.input.blur();
            },
            chooseProduct(p){
                this.focused = false;
                if(this.$refs.input) this.$refs.input.blur();
                this.$router.push('/product/' + p.id);
            },
            escapeHtml(text){
                return String(text || '')
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;');
            },
            highlight(text){
                const raw = String(text || '');
                const kw = this.keyword.trim();
                if(!kw) return this.escapeHtml(raw);
                const lower = raw.toLowerCase();
                const kl = kw.toLowerCase();
                const markStart = '<mark style="background:#fff3c4;color:#d4380d;border-radius:2px;padding:0 1px;">';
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
        mounted(){
            this.loadHistory();
        },
        beforeDestroy(){
            if(this.blurTimer) clearTimeout(this.blurTimer);
        }
    }
</script>

<style scoped>
    .search-box{
        position: relative;
        width: 100%;
        min-width: 0;
    }
    .search-form{
        display: flex;
        align-items: center;
        height: 44px;
        padding: 4px 4px 4px 14px;
        background: #fff;
        border: 1.5px solid #e1e9f2;
        border-radius: 999px;
        transition: border-color .18s, box-shadow .18s, background .18s;
    }
    .search-box.home .search-form{
        background: #f5f8fc;
        border-color: #dbe8f8;
    }
    .search-form:focus-within{
        background: #fff;
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45, 140, 240, .1);
    }
    .search-icon{
        flex: none;
        margin-right: 8px;
        color: #8b96a3;
    }
    .search-form input{
        flex: 1;
        min-width: 0;
        height: 100%;
        font-size: 14px;
        font-family: inherit;
        color: #1f2a37;
        background: transparent;
        border: none;
        outline: none;
    }
    .search-form input::placeholder{
        color: #9aa6b3;
    }
    .search-clear{
        flex: none;
        width: 20px;
        height: 20px;
        line-height: 18px;
        margin-right: 4px;
        text-align: center;
        font-size: 15px;
        color: #8b96a3;
        background: #eef2f7;
        border-radius: 50%;
        cursor: pointer;
    }
    .search-clear:hover{
        color: #fff;
        background: #b4bdc7;
    }
    .search-submit{
        flex: none;
        height: 34px;
        padding: 0 22px;
        font-size: 13.5px;
        font-weight: 600;
        font-family: inherit;
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0, #4aa3ff);
        border: none;
        border-radius: 999px;
        cursor: pointer;
        transition: box-shadow .18s, transform .18s;
    }
    .search-submit:hover{
        transform: translateY(-1px);
        box-shadow: 0 6px 14px rgba(45, 140, 240, .3);
    }

    /* 下拉面板 */
    .search-panel{
        position: absolute;
        left: 0;
        right: 0;
        top: calc(100% + 8px);
        z-index: 80;
        padding: 8px 0;
        background: #fff;
        border: 1px solid #e7edf5;
        border-radius: 14px;
        box-shadow: 0 16px 40px rgba(31, 52, 84, .14);
        max-height: 420px;
        overflow-y: auto;
    }
    .search-panel-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 6px 16px;
        font-size: 12px;
        color: #9aa6b3;
    }
    .search-panel-head a{
        color: #8b96a3;
        cursor: pointer;
        transition: color .16s;
    }
    .search-panel-head a:hover{
        color: #2d8cf0;
    }
    .search-history{
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        padding: 4px 16px 10px;
    }
    .search-history-item{
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 4px 6px 4px 12px;
        font-size: 12.5px;
        color: #4a5a6a;
        background: #f5f8fc;
        border-radius: 999px;
    }
    .search-history-item b{
        font-weight: 400;
        cursor: pointer;
    }
    .search-history-item:hover b{
        color: #2d8cf0;
    }
    .search-history-item i{
        width: 16px;
        height: 16px;
        line-height: 16px;
        text-align: center;
        font-size: 12px;
        font-style: normal;
        color: #9aa6b3;
        border-radius: 50%;
        cursor: pointer;
    }
    .search-history-item i:hover{
        color: #fff;
        background: #b4bdc7;
    }
    .search-suggest-row{
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 16px;
        font-size: 13px;
        color: #3d4b59;
        cursor: pointer;
        transition: background .14s, color .14s;
    }
    .search-suggest-row:hover{
        color: #2d8cf0;
        background: #f6faff;
    }
    .search-suggest-row em{
        font-style: normal;
        font-weight: 600;
        color: #2d8cf0;
    }
    .suggest-tag{
        flex: none;
        padding: 1px 6px;
        font-size: 11px;
        color: #2d8cf0;
        background: #eef6ff;
        border-radius: 4px;
    }
    .search-product-row{
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 7px 16px;
        cursor: pointer;
        transition: background .14s;
    }
    .search-product-row:hover{
        background: #f6faff;
    }
    .search-product-row img{
        flex: none;
        width: 40px;
        height: 40px;
        object-fit: contain;
        background: #f8fafc;
        border: 1px solid #f0f3f7;
        border-radius: 8px;
    }
    .search-product-row div{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .search-product-row b{
        font-size: 13px;
        font-weight: 500;
        color: #1f2a37;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .search-product-row small{
        font-size: 11.5px;
        color: #9aa5b1;
    }
    .search-product-row small em{
        font-style: normal;
        font-weight: 700;
        color: #ff5500;
    }
    .search-empty{
        padding: 14px 16px;
        font-size: 12.5px;
        color: #9aa6b3;
        text-align: center;
    }
    @media (max-width: 720px){
        .search-form{
            height: 40px;
            padding-left: 12px;
        }
        .search-submit{
            height: 30px;
            padding: 0 14px;
            font-size: 12.5px;
        }
    }
</style>
