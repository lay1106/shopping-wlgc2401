<template>
    <div class="seller-page">
        <div class="page-head">
            <div>
                <h1>运营配置</h1>
                <p>维护购物首页的轮播图、公告条与限时特惠活动（运营配置为全站共享；限时特惠只能选择本店在售商品）</p>
            </div>
            <div class="btn primary" :class="{ disabled: !loaded || saving }" @click="saveAll">
                {{ saving ? '保存中…' : '保存全部配置' }}
            </div>
        </div>

        <div class="page-tip" v-if="pageTip">{{ pageTip }}</div>
        <div class="page-tip error" v-if="pageError">{{ pageError }}</div>

        <div class="empty" v-if="!loaded">配置加载中…</div>

        <template v-else>
            <!-- 1. 首页轮播图 -->
            <div class="site-card">
                <div class="site-card-head">
                    <div>
                        <h2>首页轮播图</h2>
                        <p>展示在购物首页首屏中间，最多 5 张；建议图片使用白底商品图，标题简短有力</p>
                    </div>
                    <div class="btn ghost" :class="{ disabled: banners.length >= 5 }" @click="addBanner">+ 添加一张</div>
                </div>
                <div class="banner-list">
                    <div class="banner-item" v-for="(b, i) in banners" :key="i">
                        <div class="banner-item-head">
                            <b>第 {{ i + 1 }} 张</b>
                            <div class="banner-item-ops">
                                <span class="op" v-if="i > 0" @click="moveBanner(i, -1)">上移</span>
                                <span class="op" v-if="i < banners.length - 1" @click="moveBanner(i, 1)">下移</span>
                                <span class="op danger" v-if="banners.length > 1" @click="removeBanner(i)">删除</span>
                            </div>
                        </div>
                        <div class="banner-grid">
                            <div class="col">
                                <div class="label">顶部小标签</div>
                                <input class="input" maxlength="30" v-model="b.tag" placeholder="如 声动影音馆 · 影音焕新">
                            </div>
                            <div class="col">
                                <div class="label">主标题 <span class="req">必填</span></div>
                                <input class="input" maxlength="30" v-model="b.title" placeholder="如 耳机音箱 低至 ¥159">
                            </div>
                            <div class="col">
                                <div class="label">按钮文字</div>
                                <input class="input" maxlength="12" v-model="b.btn" placeholder="如 去影音馆">
                            </div>
                        </div>
                        <div class="banner-grid">
                            <div class="col wide">
                                <div class="label">副标题描述</div>
                                <input class="input" maxlength="60" v-model="b.sub" placeholder="如 AirPods、降噪耳机、桌面音箱，一站听个够">
                            </div>
                            <div class="col">
                                <div class="label">跳转链接</div>
                                <input class="input" maxlength="120" v-model="b.to" placeholder="/list?shop=声动影音馆">
                            </div>
                        </div>
                        <div class="banner-grid">
                            <div class="col wide">
                                <div class="label">配图</div>
                                <select class="input" v-model="b.img">
                                    <option v-for="img in images" :key="img.url" :value="img.url">{{ img.name }}</option>
                                </select>
                            </div>
                            <div class="col">
                                <div class="label">配色主题</div>
                                <select class="input" v-model="b.tone">
                                    <option value="blue">清新蓝</option>
                                    <option value="indigo">极客紫</option>
                                    <option value="amber">暖阳橙</option>
                                </select>
                            </div>
                            <div class="banner-preview">
                                <img :src="b.img" :alt="b.title">
                            </div>
                        </div>
                        <div class="banner-link-tips">
                            常用链接：<span @click="b.to = '/list'">/list</span>
                            <span v-for="s in shopLinks" :key="s" @click="b.to = s">/list?shop={{ s }}</span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- 2. 首页公告条 -->
            <div class="site-card">
                <div class="site-card-head">
                    <div>
                        <h2>首页公告条</h2>
                        <p>显示在购物首页顶部，用于发布满减、发券、活动等提醒，最多 120 个字</p>
                    </div>
                    <label class="switch">
                        <input type="checkbox" v-model="announcement.enabled">
                        <span class="switch-track"></span>
                        <span class="switch-text">{{ announcement.enabled ? '已开启' : '已关闭' }}</span>
                    </label>
                </div>
                <div class="label">公告内容</div>
                <textarea class="input" rows="2" maxlength="120" v-model="announcement.text"
                          placeholder="如 全场满 1000 减 200（码 wlgc2401）；三家店铺各有专享券，先领券再下单更划算。"></textarea>
                <div class="input-count">{{ announcement.text.length }}/120</div>
            </div>

            <!-- 3. 限时特惠 -->
            <div class="site-card">
                <div class="site-card-head">
                    <div>
                        <h2>限时特惠</h2>
                        <p>开启后从本店在售商品中选最多 6 件，按折扣率立减；买家端首页、商品列表、详情页与下单金额自动按特惠价计算，到期自动恢复原价</p>
                    </div>
                    <label class="switch">
                        <input type="checkbox" v-model="flash.enabled">
                        <span class="switch-track"></span>
                        <span class="switch-text">{{ flash.enabled ? '开启活动' : '关闭活动' }}</span>
                    </label>
                </div>

                <div class="flash-current" v-if="flashInfo.enabled">
                    <span class="flash-live">进行中</span>
                    <span>
                        「{{ flashInfo.title }}」立减 {{ flashInfo.discountPercent }}% ·
                        剩余 <b>{{ flashRemainText }}</b> ·
                        共 {{ flashInfo.productIds.length }} 件商品参与
                    </span>
                </div>

                <template v-if="flash.enabled">
                    <div class="banner-grid">
                        <div class="col">
                            <div class="label">活动标题 <span class="req">必填</span></div>
                            <input class="input" maxlength="20" v-model="flash.title" placeholder="如 限时特惠">
                        </div>
                        <div class="col">
                            <div class="label">立减折扣（%） <span class="req">必填</span></div>
                            <input class="input" type="number" min="1" max="99" step="1" v-model="flash.discountPercent"
                                   placeholder="如 20 表示立减 20%">
                        </div>
                        <div class="col">
                            <div class="label">持续时长（分钟） <span class="req">必填</span></div>
                            <input class="input" type="number" min="1" max="10080" step="1" v-model="flash.durationMinutes"
                                   placeholder="1 ~ 10080 分钟">
                        </div>
                    </div>
                    <div class="flash-hint">
                        折扣示例：商品原价 ¥100，立减 20% 后买家实付 ¥80；活动结束后恢复原价。每次保存会重新开始计时。
                    </div>

                    <div class="label flash-prod-label">
                        参与商品（已选 {{ flash.productIds.length }}/6，仅本店在售商品）
                    </div>
                    <div class="empty small" v-if="!ownProducts.length">
                        本店还没有在售商品，先去 <router-link to="/seller/products" class="link">商品管理</router-link> 添加或上架商品
                    </div>
                    <div class="flash-products" v-else>
                        <div class="flash-product" v-for="p in ownProducts" :key="p.id"
                             :class="{ on: isFlashPicked(p.id), disabled: !isFlashPicked(p.id) && flash.productIds.length >= 6 }"
                             @click="toggleFlashProduct(p.id)">
                            <img :src="p.image" :alt="p.name" loading="lazy">
                            <div class="flash-product-info">
                                <b>{{ p.name }}</b>
                                <span>原价 ¥{{ p.cost }} <template v-if="isFlashPicked(p.id)">→ 特惠 ¥{{ promoPreview(p.cost) }}</template></span>
                            </div>
                            <span class="flash-check">{{ isFlashPicked(p.id) ? '✓' : '+' }}</span>
                        </div>
                    </div>
                </template>
                <div class="flash-off-tip" v-else>
                    当前不开启限时特惠，买家端全部按原价销售。勾选上方开关并选择商品即可发起活动。
                </div>
            </div>

            <div class="save-bar">
                <div class="save-bar-text">修改后请点击保存，配置会立即生效到买家端首页</div>
                <div class="btn primary" :class="{ disabled: saving }" @click="saveAll">
                    {{ saving ? '保存中…' : '保存全部配置' }}
                </div>
            </div>
        </template>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../../api';

    function pad(n){
        return n < 10 ? '0' + n : '' + n;
    }

    export default {
        name: 'seller-site',
        data(){
            return {
                loaded: false,
                saving: false,
                pageTip: '',
                pageError: '',
                images: [],
                products: [],
                banners: [],
                announcement: { enabled: true, text: '' },
                flash: {
                    enabled: false,
                    title: '限时特惠',
                    discountPercent: 20,
                    durationMinutes: 120,
                    productIds: []
                },
                flashInfo: { enabled: false, title: '', discountPercent: 0, endsAt: 0, productIds: [] },
                nowTick: Date.now(),
                nowTimer: null
            };
        },
        computed: {
            shopName(){
                return this.$store.state.shopName || '';
            },
            shopLinks(){
                const names = [];
                (this.$store.state.productList || []).forEach(p => {
                    if(p.shopName && names.indexOf(p.shopName) < 0) names.push(p.shopName);
                });
                return names.length ? names : ['声动影音馆', '极客外设馆', '生活优选馆'];
            },
            ownProducts(){
                return this.products.filter(p => p.status === 1);
            },
            flashRemainText(){
                const left = Math.max(0, Number(this.flashInfo.endsAt) - this.nowTick);
                if(!this.flashInfo.enabled || left <= 0) return '已结束';
                const totalSec = Math.floor(left / 1000);
                const h = Math.floor(totalSec / 3600);
                const m = Math.floor((totalSec % 3600) / 60);
                const s = totalSec % 60;
                if(h > 0) return h + ' 小时 ' + pad(m) + ' 分 ' + pad(s) + ' 秒';
                return m + ' 分 ' + pad(s) + ' 秒';
            }
        },
        created(){
            this.loadAll();
            // 每秒刷新倒计时显示；活动自然到期后关闭「进行中」标记
            this.nowTimer = setInterval(() => {
                this.nowTick = Date.now();
                if(this.flashInfo.enabled && this.flashInfo.endsAt <= this.nowTick){
                    this.flashInfo = Object.assign({}, this.flashInfo, { enabled: false });
                }
            }, 1000);
        },
        beforeDestroy(){
            if(this.nowTimer) clearInterval(this.nowTimer);
        },
        methods: {
            loadAll(){
                Promise.all([
                    api('/api/site'),
                    api('/api/seller/images').catch(() => null),
                    api('/api/seller/products').catch(() => null)
                ]).then(([siteRes, imgRes, prodRes]) => {
                    this.loaded = true;
                    if(handleUnauthorized(siteRes)) return;
                    if(imgRes && imgRes.ok) this.images = imgRes.data.images || [];
                    if(prodRes && prodRes.ok) this.products = prodRes.data.products || [];
                    if(!siteRes.ok){
                        this.pageError = siteRes.data.message || '配置加载失败';
                        return;
                    }
                    this.applySite(siteRes.data, true);
                }).catch(() => {
                    this.loaded = true;
                    this.pageError = '网络异常，请确认后端服务已启动';
                });
            },
            // 把服务端返回的站点配置填进表单
            applySite(site, fillForm){
                const data = site || {};
                this.flashInfo = data.flash || { enabled: false, title: '', discountPercent: 0, endsAt: 0, productIds: [] };
                if(!fillForm) return;
                const banners = Array.isArray(data.banners) ? data.banners : [];
                this.banners = banners.map(b => ({
                    tag: b.tag || '',
                    title: b.title || '',
                    sub: b.sub || '',
                    btn: b.btn || '',
                    to: b.to || '/list',
                    img: b.img || (this.images[0] && this.images[0].url) || '',
                    tone: b.tone || 'blue'
                }));
                if(!this.banners.length){
                    this.banners = [this.emptyBanner()];
                }
                const ann = data.announcement || {};
                this.announcement = {
                    enabled: ann.enabled !== false,
                    text: String(ann.text || '')
                };
                const f = data.flash || {};
                const active = !!f.enabled && Number(f.endsAt) > Date.now();
                this.flash = {
                    enabled: active,
                    title: f.title || '限时特惠',
                    discountPercent: active ? Number(f.discountPercent) || 20 : 20,
                    durationMinutes: active
                        ? Math.max(1, Math.ceil((Number(f.endsAt) - Date.now()) / 60000))
                        : 120,
                    productIds: Array.isArray(f.productIds) ? f.productIds.map(Number) : []
                };
            },
            emptyBanner(){
                return {
                    tag: '',
                    title: '',
                    sub: '',
                    btn: '去看看',
                    to: '/list',
                    img: (this.images[0] && this.images[0].url) || '/images/airPods.jpg',
                    tone: 'blue'
                };
            },
            addBanner(){
                if(this.banners.length >= 5) return;
                const tones = ['blue', 'indigo', 'amber'];
                const b = this.emptyBanner();
                b.tone = tones[this.banners.length % tones.length];
                this.banners.push(b);
            },
            removeBanner(index){
                if(this.banners.length <= 1) return;
                this.banners.splice(index, 1);
            },
            moveBanner(index, dir){
                const target = index + dir;
                if(target < 0 || target >= this.banners.length) return;
                const arr = this.banners;
                const tmp = arr[index];
                arr.splice(index, 1, arr[target]);
                arr.splice(target, 1, tmp);
            },
            isFlashPicked(id){
                return this.flash.productIds.indexOf(Number(id)) > -1;
            },
            toggleFlashProduct(id){
                const pid = Number(id);
                const idx = this.flash.productIds.indexOf(pid);
                if(idx > -1){
                    this.flash.productIds.splice(idx, 1);
                    return;
                }
                if(this.flash.productIds.length >= 6){
                    this.pageError = '限时特惠最多选择 6 件商品';
                    return;
                }
                this.flash.productIds.push(pid);
            },
            promoPreview(cost){
                const pct = Number(this.flash.discountPercent);
                if(!(pct > 0 && pct < 100)) return cost;
                const sale = Math.round(Number(cost) * (100 - pct)) / 100;
                return sale > 0 ? sale : cost;
            },
            validate(){
                for(let i = 0; i < this.banners.length; i++){
                    const b = this.banners[i];
                    if(!String(b.title || '').trim()){
                        return '第 ' + (i + 1) + ' 张轮播图的主标题不能为空';
                    }
                    if(!b.img){
                        return '第 ' + (i + 1) + ' 张轮播图还没有选择配图';
                    }
                }
                if(this.announcement.text.length > 120){
                    return '公告不能超过 120 个字';
                }
                if(this.flash.enabled){
                    const pct = Number(this.flash.discountPercent);
                    if(!(pct >= 1 && pct <= 99) || Math.floor(pct) !== pct){
                        return '立减折扣请填写 1~99 的整数';
                    }
                    const minutes = Number(this.flash.durationMinutes);
                    if(!(minutes >= 1 && minutes <= 10080) || Math.floor(minutes) !== minutes){
                        return '持续时长请填写 1~10080 的整数分钟';
                    }
                    if(!String(this.flash.title || '').trim()){
                        return '请填写限时特惠活动标题';
                    }
                    if(!this.flash.productIds.length){
                        return '请至少选择一件本店在售商品参加限时特惠';
                    }
                }
                return '';
            },
            saveAll(){
                if(!this.loaded || this.saving) return;
                this.pageTip = '';
                this.pageError = '';
                const err = this.validate();
                if(err){
                    this.pageError = err;
                    return;
                }
                const payload = {
                    banners: this.banners.map(b => ({
                        tag: b.tag,
                        title: b.title,
                        sub: b.sub,
                        btn: b.btn,
                        to: b.to || '/list',
                        img: b.img,
                        tone: b.tone
                    })),
                    announcement: {
                        enabled: !!this.announcement.enabled,
                        text: this.announcement.text
                    },
                    flash: {
                        enabled: !!this.flash.enabled,
                        title: this.flash.title,
                        discountPercent: Number(this.flash.discountPercent),
                        durationMinutes: Number(this.flash.durationMinutes),
                        productIds: this.flash.productIds.slice(0, 6)
                    }
                };
                this.saving = true;
                api('/api/site', {
                    method: 'PUT',
                    body: JSON.stringify(payload)
                }).then(result => {
                    this.saving = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.pageError = result.data.message || '保存失败';
                        return;
                    }
                    this.flashInfo = result.data.flash || this.flashInfo;
                    // 保存后活动重新计时：表单里的时长仍保留，方便再次调整
                    if(result.data.flash && result.data.flash.enabled){
                        const mins = Math.max(1, Math.ceil((Number(result.data.flash.endsAt) - Date.now()) / 60000));
                        this.flash.durationMinutes = mins;
                    }
                    this.pageTip = result.data.message || '运营配置已保存，买家端首页已生效';
                    // 刷新商品列表，保证买家端首页数据同步
                    this.$store.dispatch('getProductList');
                }).catch(() => {
                    this.saving = false;
                    this.pageError = '网络异常，请稍后重试';
                });
            }
        }
    };
</script>

<style scoped>
    .seller-page{
        margin: 24px;
        padding-bottom: 24px;
    }
    .page-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 14px;
        gap: 14px;
        flex-wrap: wrap;
    }
    .page-head h1{
        font-size: 20px;
        font-weight: 600;
        color: #1f2a37;
    }
    .page-head p{
        margin-top: 6px;
        font-size: 13px;
        color: #8b96a3;
        line-height: 1.6;
    }
    .page-tip{
        margin-bottom: 12px;
        padding: 10px 14px;
        font-size: 13px;
        color: #0f8a4d;
        background: #eefaf2;
        border: 1px solid #d5f2e2;
        border-radius: 6px;
    }
    .page-tip.error{
        color: #d92d20;
        background: #fef3f2;
        border-color: #fde2df;
    }
    .empty{
        padding: 48px 0;
        text-align: center;
        color: #8b96a3;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 10px;
    }
    .empty.small{
        padding: 24px 12px;
        font-size: 13px;
    }
    .link{ color: #2d8cf0; }
    .site-card{
        margin-bottom: 16px;
        padding: 20px 24px 22px;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 12px;
    }
    .site-card-head{
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        margin-bottom: 16px;
    }
    .site-card-head h2{
        font-size: 16px;
        font-weight: 600;
        color: #1f2a37;
    }
    .site-card-head p{
        margin-top: 5px;
        font-size: 12.5px;
        line-height: 1.6;
        color: #8b96a3;
        max-width: 720px;
    }
    /* 轮播 */
    .banner-list{
        display: flex;
        flex-direction: column;
        gap: 14px;
    }
    .banner-item{
        padding: 14px 16px 12px;
        background: #fafbfd;
        border: 1px solid #eef1f5;
        border-radius: 10px;
    }
    .banner-item-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 10px;
        font-size: 13px;
        color: #1f2a37;
    }
    .banner-item-ops{
        display: flex;
        gap: 4px;
    }
    .banner-grid{
        display: flex;
        gap: 12px;
        margin-bottom: 8px;
    }
    .col{
        flex: 1;
        min-width: 0;
    }
    .col.wide{
        flex: 2;
    }
    .label{
        margin-bottom: 6px;
        font-size: 12.5px;
        color: #5c6b77;
    }
    .req{
        margin-left: 4px;
        padding: 0 5px;
        font-size: 11px;
        color: #f2352e;
        background: rgba(242,53,46,.08);
        border-radius: 3px;
    }
    .input{
        display: block;
        width: 100%;
        box-sizing: border-box;
        padding: 8px 11px;
        font-family: inherit;
        font-size: 13px;
        line-height: 1.6;
        color: #222;
        background: #fff;
        border: 1px solid #dddee1;
        border-radius: 6px;
        outline: none;
        resize: vertical;
        transition: border-color .2s, box-shadow .2s;
    }
    select.input{ height: 36px; }
    .input:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.12);
    }
    .banner-preview{
        flex: none;
        width: 64px;
        display: flex;
        align-items: flex-end;
    }
    .banner-preview img{
        width: 64px;
        height: 64px;
        object-fit: contain;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 8px;
    }
    .banner-link-tips{
        margin-top: 4px;
        font-size: 11.5px;
        color: #9aa5b1;
    }
    .banner-link-tips span{
        display: inline-block;
        margin-right: 6px;
        padding: 1px 7px;
        color: #2d8cf0;
        background: #f1f7ff;
        border: 1px solid #dbeafe;
        border-radius: 4px;
        cursor: pointer;
    }
    .banner-link-tips span:hover{
        color: #fff;
        background: #2d8cf0;
        border-color: #2d8cf0;
    }
    /* 开关 */
    .switch{
        flex: none;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        user-select: none;
    }
    .switch input{
        position: absolute;
        opacity: 0;
        pointer-events: none;
    }
    .switch-track{
        position: relative;
        width: 40px;
        height: 22px;
        background: #d5dbe3;
        border-radius: 999px;
        transition: background .18s;
    }
    .switch-track::after{
        content: '';
        position: absolute;
        left: 2px;
        top: 2px;
        width: 18px;
        height: 18px;
        background: #fff;
        border-radius: 50%;
        box-shadow: 0 1px 4px rgba(0,0,0,.18);
        transition: transform .18s;
    }
    .switch input:checked + .switch-track{ background: #2d8cf0; }
    .switch input:checked + .switch-track::after{ transform: translateX(18px); }
    .switch-text{
        font-size: 12.5px;
        color: #5c6b77;
        white-space: nowrap;
    }
    .input-count{
        margin-top: 4px;
        font-size: 11.5px;
        color: #b4bdc7;
        text-align: right;
    }
    /* 限时特惠 */
    .flash-current{
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-bottom: 14px;
        padding: 9px 12px;
        font-size: 12.5px;
        color: #b45309;
        background: #fff8ec;
        border: 1px solid #ffe2b8;
        border-radius: 8px;
    }
    .flash-current b{ color: #e4393c; }
    .flash-live{
        padding: 1px 8px;
        font-size: 11px;
        font-weight: 600;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45, #f5222d);
        border-radius: 999px;
    }
    .flash-hint{
        margin: 2px 0 14px;
        font-size: 12px;
        color: #9aa5b1;
    }
    .flash-prod-label{
        margin-bottom: 8px;
        font-weight: 600;
        color: #3c4854;
    }
    .flash-products{
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
    }
    .flash-product{
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 10px;
        background: #fff;
        border: 1.5px solid #eef1f5;
        border-radius: 10px;
        cursor: pointer;
        transition: border-color .16s, background .16s, box-shadow .16s;
    }
    .flash-product:hover{
        border-color: #bcdcff;
    }
    .flash-product.on{
        border-color: #2d8cf0;
        background: #f5faff;
        box-shadow: 0 4px 12px rgba(45,140,240,.1);
    }
    .flash-product.disabled{
        opacity: .5;
        cursor: not-allowed;
    }
    .flash-product img{
        flex: none;
        width: 42px;
        height: 42px;
        object-fit: contain;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 6px;
    }
    .flash-product-info{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .flash-product-info b{
        font-size: 12.5px;
        font-weight: 500;
        color: #1f2a37;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .flash-product-info span{
        font-size: 11.5px;
        color: #8b96a3;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .flash-check{
        flex: none;
        width: 22px;
        height: 22px;
        line-height: 20px;
        text-align: center;
        font-size: 13px;
        font-weight: 700;
        color: #2d8cf0;
        background: #eaf3ff;
        border-radius: 50%;
    }
    .flash-product.on .flash-check{
        color: #fff;
        background: #2d8cf0;
    }
    .flash-off-tip{
        padding: 12px 14px;
        font-size: 12.5px;
        color: #8b96a3;
        background: #f8fafc;
        border: 1px dashed #e2e8f0;
        border-radius: 8px;
    }
    .save-bar{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        flex-wrap: wrap;
        padding: 14px 20px;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 12px;
    }
    .save-bar-text{
        font-size: 12.5px;
        color: #8b96a3;
    }
    /* 按钮 */
    .btn{
        display: inline-block;
        padding: 9px 20px;
        font-size: 13px;
        border-radius: 7px;
        cursor: pointer;
        user-select: none;
        transition: opacity .18s, filter .18s;
        white-space: nowrap;
    }
    .btn:hover{ filter: brightness(1.03); }
    .btn.primary{
        color: #fff;
        background: #2d8cf0;
    }
    .btn.ghost{
        color: #5c6b77;
        background: #f5f7fa;
        border: 1px solid #e2e7ed;
    }
    .btn.disabled{
        opacity: .55;
        cursor: not-allowed;
    }
    .op{
        margin-left: 12px;
        font-size: 12.5px;
        color: #2d8cf0;
        cursor: pointer;
    }
    .op:hover{ text-decoration: underline; }
    .op.danger{ color: #f2352e; }
    @media (max-width: 900px){
        .flash-products{ grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .banner-grid{ flex-wrap: wrap; }
        .col{ flex: 1 1 46%; }
        .col.wide{ flex: 1 1 100%; }
    }
    @media (max-width: 640px){
        .seller-page{ margin: 12px; }
        .page-head{ flex-direction: column; align-items: flex-start; }
        .site-card{ padding: 16px; }
        .site-card-head{ flex-direction: column; }
        .flash-products{ grid-template-columns: 1fr; }
        .col{ flex: 1 1 100%; }
        .banner-preview{ display: none; }
    }
</style>
