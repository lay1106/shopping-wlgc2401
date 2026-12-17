<template>
    <div class="seller-page">
        <div class="page-head">
            <div>
                <h1>店铺资料</h1>
                <p>修改店铺名称、店铺简介与店铺 logo；保存后买家端商品卡片、商品详情和首页店铺专区会同步展示最新信息</p>
            </div>
            <div class="btn primary" :class="{ disabled: !loaded || saving }" @click="save">
                {{ saving ? '保存中…' : '保存店铺资料' }}
            </div>
        </div>

        <div class="page-tip" v-if="pageTip">{{ pageTip }}</div>
        <div class="page-tip error" v-if="pageError">{{ pageError }}</div>

        <div class="empty" v-if="!loaded">店铺资料加载中…</div>

        <div class="shop-layout" v-else>
            <div class="site-card">
                <div class="site-card-head">
                    <div>
                        <h2>基本信息</h2>
                        <p>店铺名称会展示在商品详情页「店铺」标识、首页店铺专区与买家咨询会话中</p>
                    </div>
                </div>

                <div class="label">店铺名称 <span class="req">必填</span></div>
                <input class="input" maxlength="30" v-model.trim="form.name" placeholder="如 声动影音馆"
                       @input="pageError = ''">
                <div class="input-count">{{ form.name.length }}/30</div>

                <div class="label">店铺简介</div>
                <textarea class="input" rows="4" maxlength="200" v-model.trim="form.intro"
                          placeholder="一句话介绍店铺主营方向、服务承诺，如：专注影音好物，正品保障，全场满 99 包邮。"
                          @input="pageError = ''"></textarea>
                <div class="input-count">{{ form.intro.length }}/200</div>

                <div class="label">店铺 logo</div>
                <div class="logo-row">
                    <div class="logo-preview">
                        <img v-if="form.logo" :src="form.logo" alt="店铺 logo">
                        <span v-else>{{ (form.name || '店').slice(0, 1) }}</span>
                    </div>
                    <div class="logo-ops">
                        <input ref="logoFile" type="file" accept="image/jpeg,image/png,image/webp" class="hidden-file" @change="onLogoFile">
                        <span class="btn primary" :class="{ disabled: uploading }" @click="pickLogo">
                            {{ uploading ? '上传中…' : '上传 logo' }}
                        </span>
                        <span class="btn ghost" v-if="form.logo" @click="form.logo = ''">移除 logo</span>
                        <span class="btn ghost" @click="showPicker = !showPicker">{{ showPicker ? '收起图库' : '从商品图库选择' }}</span>
                        <p class="logo-hint">支持 JPG / PNG / WebP，单张不超过 2MB；不设置时使用店铺名首字作为头像。</p>
                    </div>
                </div>
                <div class="logo-picker" v-if="showPicker">
                    <div class="logo-pick-item" v-for="img in images" :key="img.url"
                         :class="{ on: form.logo === img.url }" @click="form.logo = img.url">
                        <img :src="img.url" :alt="img.name" loading="lazy">
                    </div>
                </div>

                <div class="shop-foot">
                    <span class="shop-meta">店铺账号：{{ seller }} · 商品数：{{ productCount }} 件</span>
                    <div class="btn primary" :class="{ disabled: saving }" @click="save">
                        {{ saving ? '保存中…' : '保存店铺资料' }}
                    </div>
                </div>
            </div>

            <div class="site-card shop-preview-card">
                <div class="site-card-head">
                    <div>
                        <h2>买家端预览</h2>
                        <p>下面是店铺在买家端的大致展示效果</p>
                    </div>
                </div>
                <div class="preview-shop">
                    <div class="preview-logo">
                        <img v-if="form.logo" :src="form.logo" alt="店铺 logo">
                        <span v-else>{{ (form.name || '店').slice(0, 1) }}</span>
                    </div>
                    <div class="preview-info">
                        <b>{{ form.name || '未命名店铺' }}</b>
                        <p>{{ form.intro || '还没有填写店铺简介，买家会看到这里的介绍文案。' }}</p>
                    </div>
                </div>
                <div class="preview-tips">
                    <p>· 店铺名称：显示在商品详情页「店铺」标识、首页三店直营卡片</p>
                    <p>· 店铺简介：显示在商品详情页店铺信息条、首页店铺卡片</p>
                    <p>· 店铺 logo：显示在商品详情页店铺标识与首页店铺卡片</p>
                </div>
                <router-link to="/seller/products" class="preview-link">去管理商品 →</router-link>
            </div>
        </div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../../api';

    export default {
        name: 'seller-shop',
        data(){
            return {
                loaded: false,
                saving: false,
                uploading: false,
                showPicker: false,
                pageTip: '',
                pageError: '',
                seller: '',
                productCount: 0,
                images: [],
                form: { name: '', intro: '', logo: '' }
            };
        },
        computed: {
            username(){
                return this.$store.state.username || '';
            }
        },
        created(){
            this.load();
        },
        methods: {
            load(){
                Promise.all([
                    api('/api/seller/shop'),
                    api('/api/seller/images').catch(() => null)
                ]).then(([shopRes, imgRes]) => {
                    this.loaded = true;
                    if(handleUnauthorized(shopRes)) return;
                    if(imgRes && imgRes.ok) this.images = imgRes.data.images || [];
                    if(!shopRes.ok){
                        this.pageError = shopRes.data.message || '店铺资料加载失败';
                        return;
                    }
                    const shop = shopRes.data.shop || {};
                    this.seller = shop.seller || '';
                    this.productCount = shop.productCount || 0;
                    this.form = {
                        name: shop.name || '',
                        intro: shop.intro || '',
                        logo: shop.logo || ''
                    };
                }).catch(() => {
                    this.loaded = true;
                    this.pageError = '网络异常，请确认后端服务已启动';
                });
            },
            pickLogo(){
                if(this.uploading) return;
                if(this.$refs.logoFile) this.$refs.logoFile.click();
            },
            onLogoFile(e){
                const file = e.target.files && e.target.files[0];
                if(!file) return;
                if(!/^image\/(jpeg|png|webp)$/i.test(file.type)){
                    this.pageError = '仅支持 JPG / PNG / WebP 图片';
                    this.pageTip = '';
                    e.target.value = '';
                    return;
                }
                if(file.size > 2 * 1024 * 1024){
                    this.pageError = '图片过大，请压缩后再上传（单张最大 2MB）';
                    this.pageTip = '';
                    e.target.value = '';
                    return;
                }
                this.uploading = true;
                this.pageError = '';
                this.pageTip = '';
                const reader = new FileReader();
                reader.onload = () => {
                    api('/api/uploads', {
                        method: 'POST',
                        body: JSON.stringify({ dataUrl: reader.result })
                    }).then(result => {
                        this.uploading = false;
                        if(handleUnauthorized(result)) return;
                        if(!result.ok){
                            this.pageError = result.data.message || 'logo 上传失败';
                            return;
                        }
                        this.form.logo = result.data.url || '';
                        this.pageTip = 'logo 已上传，记得点击「保存店铺资料」生效';
                    }).catch(() => {
                        this.uploading = false;
                        this.pageError = '网络异常，logo 上传失败';
                    });
                };
                reader.onerror = () => {
                    this.uploading = false;
                    this.pageError = '读取图片失败，请重新选择';
                };
                reader.readAsDataURL(file);
                e.target.value = '';
            },
            save(){
                if(this.saving) return;
                this.pageError = '';
                this.pageTip = '';
                if(!this.form.name){
                    this.pageError = '请填写店铺名称';
                    return;
                }
                this.saving = true;
                api('/api/seller/shop', {
                    method: 'PUT',
                    body: JSON.stringify({
                        shopName: this.form.name,
                        shopIntro: this.form.intro,
                        shopLogo: this.form.logo
                    })
                }).then(result => {
                    this.saving = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.pageError = result.data.message || '保存失败';
                        return;
                    }
                    const shop = result.data.shop || {};
                    this.form = { name: shop.name || '', intro: shop.intro || '', logo: shop.logo || '' };
                    this.pageTip = result.data.message || '店铺资料已保存';
                    // 顶栏 / 其他页面的店铺名同步更新
                    this.$store.commit('getShopName', this.form.name);
                    window.localStorage.setItem('shopName', this.form.name);
                }).catch(() => {
                    this.saving = false;
                    this.pageError = '网络异常，请稍后重试';
                });
            }
        }
    };
</script>

<style scoped>
    .shop-layout{
        display: grid;
        grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
        gap: 16px;
        align-items: start;
    }
    .shop-layout .site-card{ margin-bottom: 0; }
    .shop-layout .input-count{ text-align: right; }
    .logo-row{
        display: flex;
        align-items: center;
        gap: 16px;
        margin-top: 8px;
    }
    .logo-preview{
        flex: none;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 72px;
        height: 72px;
        font-size: 28px;
        font-weight: 800;
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0, #63b3ff);
        border-radius: 16px;
        overflow: hidden;
        box-shadow: 0 8px 18px rgba(45,140,240,.22);
    }
    .logo-preview img{
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
    }
    .logo-ops{
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
    }
    .hidden-file{ display: none; }
    .logo-hint{
        width: 100%;
        font-size: 12px;
        color: #9aa5b1;
    }
    .logo-picker{
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 12px;
        padding: 10px;
        background: #f8fafc;
        border: 1px solid #eef1f5;
        border-radius: 10px;
        max-height: 200px;
        overflow-y: auto;
    }
    .logo-pick-item{
        width: 54px;
        height: 54px;
        padding: 3px;
        background: #fff;
        border: 1.5px solid #e5eaf1;
        border-radius: 9px;
        cursor: pointer;
        box-sizing: border-box;
    }
    .logo-pick-item img{
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
    }
    .logo-pick-item:hover{ border-color: #9ccfff; }
    .logo-pick-item.on{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 2px rgba(45,140,240,.15);
    }
    .shop-foot{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        margin-top: 22px;
        padding-top: 16px;
        border-top: 1px dashed #eef1f5;
    }
    .shop-meta{
        font-size: 12.5px;
        color: #8b96a3;
    }
    .preview-shop{
        display: flex;
        align-items: center;
        gap: 14px;
        margin-top: 16px;
        padding: 16px;
        background: linear-gradient(135deg, #f5faff, #eef6ff);
        border: 1px solid #dcebff;
        border-radius: 14px;
    }
    .preview-logo{
        flex: none;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 56px;
        height: 56px;
        font-size: 22px;
        font-weight: 800;
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0, #63b3ff);
        border-radius: 50%;
        overflow: hidden;
    }
    .preview-logo img{
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
    }
    .preview-info b{
        font-size: 15px;
        color: #1f2a37;
    }
    .preview-info p{
        margin-top: 5px;
        font-size: 12.5px;
        line-height: 1.65;
        color: #5c6b77;
        word-break: break-word;
    }
    .preview-tips{
        margin-top: 14px;
        padding: 12px 14px;
        font-size: 12.5px;
        line-height: 1.9;
        color: #7a8794;
        background: #fafbfd;
        border: 1px solid #eef1f5;
        border-radius: 10px;
    }
    .preview-link{
        display: inline-block;
        margin-top: 14px;
        font-size: 13px;
        color: #2d8cf0;
    }
    @media (max-width: 900px){
        .shop-layout{
            grid-template-columns: 1fr;
        }
    }
    @media (max-width: 640px){
        .logo-row{
            flex-direction: column;
            align-items: flex-start;
        }
    }

    /* ---------- 卖家后台基础样式 ---------- */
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
    .input:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.12);
    }
    .input-count{
        margin: 4px 0 14px;
        font-size: 11.5px;
        color: #b4bdc7;
    }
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
    @media (max-width: 640px){
        .seller-page{ margin: 12px; }
        .page-head{ flex-direction: column; align-items: flex-start; }
        .site-card{ padding: 16px; }
    }
</style>
