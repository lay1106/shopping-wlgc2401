<template>
    <div class="coupons-page">
        <div class="coupons-head">
            <div>
                <router-link to="/home" class="coupons-back-link">← 返回首页</router-link>
                <h1>领券中心</h1>
                <p>先领券再下单，满额立减更划算 · 每张券每个账号限领 1 张</p>
            </div>
            <router-link to="/cart" class="coupons-cart-btn">去购物车 →</router-link>
        </div>

        <div class="coupons-loading" v-if="!loaded">
            <div class="coupons-spinner"></div>
            <p>优惠券加载中…</p>
        </div>

        <template v-else>
            <template v-if="coupons.length">
                <div class="coupon-group" v-for="g in groups" :key="g.key">
                    <div class="coupon-group-title">
                        {{ g.title }}
                        <small>{{ g.sub }}</small>
                    </div>
                    <div class="coupons-grid">
                        <div class="coupon-card" v-for="c in g.list" :key="c.code"
                             :class="{ 'is-used': c.used, 'is-claimed': c.claimed && !c.used, 'is-expired': c.expired }">
                            <div class="coupon-left">
                                <div class="coupon-amount"><i>¥</i>{{ c.amount }}</div>
                                <div class="coupon-min">
                                    {{ c.minAmount > 0 ? '满 ' + c.minAmount + ' 元可用' : '无门槛使用' }}
                                </div>
                            </div>
                            <div class="coupon-right">
                                <div class="coupon-top">
                                    <span class="coupon-tag" :class="{ shop: c.scope === 'shop' }">
                                        {{ c.scope === 'shop' ? c.shopName + ' 专享' : '平台券' }}
                                    </span>
                                    <span class="coupon-state expired" v-if="c.expired">已过期</span>
                                    <span class="coupon-state" v-else-if="c.used">已使用</span>
                                    <span class="coupon-state claimed" v-else-if="c.claimed">已领取</span>
                                </div>
                                <h3>{{ c.remark || (c.scope === 'shop' ? c.shopName + '专享优惠' : '全场通用') }}</h3>
                                <div class="coupon-code">券码 <code>{{ c.code }}</code></div>
                                <button type="button"
                                        class="coupon-btn"
                                        :class="{ claimed: c.claimed && !c.used, used: c.used || c.expired || (!c.claimed && c.remaining === 0) }"
                                        :disabled="c.used || c.expired || claiming === c.code || (!c.claimed && c.remaining === 0)"
                                        @click="handleAction(c)">
                                    <template v-if="c.expired">已过期</template>
                                    <template v-else-if="c.used">已使用</template>
                                    <template v-else-if="c.claimed">已领取 · 去购物车使用 →</template>
                                    <template v-else-if="c.remaining === 0">已领完</template>
                                    <template v-else>{{ claiming === c.code ? '领取中…' : '立即领取' }}</template>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </template>
            <div class="coupons-empty" v-else>
                <div class="coupons-empty-icon">🎫</div>
                <p>暂无可领取的优惠券</p>
                <router-link to="/list" class="coupons-empty-btn">先去逛逛商品</router-link>
            </div>
        </template>

        <div class="coupons-tips">
            <h4>使用说明</h4>
            <p>1. 领取后可在购物车「我的优惠券」里一键使用，结算时也可以手动输入券码。</p>
            <p>2. 平台券全场通用；店铺专享券仅限对应店铺的商品使用，下单时会自动校验。</p>
            <p>3. 每张券每个账号限领 1 张、限用 1 次，请在有效期内使用；订单退货后优惠券不返还。</p>
        </div>

        <div class="coupons-toast" v-if="toast">{{ toast }}</div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../api';

    export default {
        name: 'coupons',
        data(){
            return {
                coupons: [],
                loaded: false,
                claiming: '',
                toast: '',
                timer: null
            };
        },
        computed: {
            // 按平台券 / 店铺专享券分组展示
            groups(){
                const platform = this.coupons.filter(c => c.scope !== 'shop');
                const shop = this.coupons.filter(c => c.scope === 'shop');
                const list = [];
                if(platform.length){
                    list.push({
                        key: 'platform',
                        title: '平台通用券',
                        sub: '全场通用，满额立减',
                        list: platform
                    });
                }
                if(shop.length){
                    list.push({
                        key: 'shop',
                        title: '店铺专享券',
                        sub: '仅限对应店铺的商品使用',
                        list: shop
                    });
                }
                return list;
            }
        },
        created(){
            this.loadCoupons();
        },
        beforeDestroy(){
            if(this.timer) clearTimeout(this.timer);
        },
        methods: {
            loadCoupons(){
                api('/api/coupons')
                    .then(result => {
                        if(handleUnauthorized(result)) return;
                        this.loaded = true;
                        if(result.ok){
                            this.coupons = result.data.coupons || [];
                        }
                    })
                    .catch(() => {
                        this.loaded = true;
                        this.showToast('网络异常，请确认服务已启动');
                    });
            },
            showToast(msg){
                this.toast = msg;
                if(this.timer) clearTimeout(this.timer);
                this.timer = setTimeout(() => { this.toast = ''; }, 2200);
            },
            handleAction(c){
                if(c.used || this.claiming) return;
                if(c.expired){
                    this.showToast('该优惠券已过期');
                    return;
                }
                if(c.claimed){
                    // 店铺券：先把对应店铺的筛选带过去，方便凑单使用
                    if(c.scope === 'shop' && c.shopName){
                        this.$router.push({ path: '/list', query: { shop: c.shopName } });
                    }else{
                        this.$router.push('/cart');
                    }
                    return;
                }
                if(c.remaining === 0){
                    this.showToast('该优惠券已被领完');
                    return;
                }
                this.claiming = c.code;
                api('/api/coupons/' + encodeURIComponent(c.code) + '/claim', { method: 'POST' })
                    .then(result => {
                        this.claiming = '';
                        if(handleUnauthorized(result)) return;
                        if(result.ok){
                            c.claimed = true;
                            this.showToast(c.scope === 'shop'
                                ? '领取成功，仅限「' + c.shopName + '」商品使用'
                                : '领取成功，已放入你的券包');
                            return;
                        }
                        this.showToast(result.data.message || '领取失败，请稍后再试');
                        if(result.status === 409) this.loadCoupons();
                    })
                    .catch(() => {
                        this.claiming = '';
                        this.showToast('网络异常，请稍后再试');
                    });
            }
        }
    };
</script>

<style scoped>
    .coupons-page{
        position: relative;
        max-width: 1080px;
        margin: 0 auto;
        padding: 24px 20px 56px;
    }
    .coupons-head{
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 20px;
    }
    .coupons-back-link{
        display: inline-block;
        margin-bottom: 8px;
        font-size: 13px;
        color: #8b96a3;
        transition: color .18s;
    }
    .coupons-back-link:hover{
        color: #2d8cf0;
    }
    .coupons-head h1{
        font-size: 24px;
        font-weight: 700;
        color: #1f2a37;
        letter-spacing: .5px;
    }
    .coupons-head p{
        margin-top: 6px;
        font-size: 13px;
        color: #8b96a3;
    }
    .coupons-cart-btn{
        flex: none;
        display: inline-flex;
        align-items: center;
        height: 38px;
        padding: 0 20px;
        font-size: 13px;
        font-weight: 600;
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0, #4aa3ff);
        border-radius: 999px;
        box-shadow: 0 6px 16px rgba(45, 140, 240, .24);
        transition: transform .16s;
    }
    .coupons-cart-btn:hover{
        transform: translateY(-2px);
    }

    .coupon-group + .coupon-group{
        margin-top: 26px;
    }
    .coupon-group-title{
        display: flex;
        align-items: baseline;
        gap: 10px;
        margin-bottom: 14px;
        font-size: 17px;
        font-weight: 700;
        color: #1f2a37;
    }
    .coupon-group-title small{
        font-size: 12.5px;
        font-weight: 400;
        color: #8b96a3;
    }
    .coupons-grid{
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 18px;
    }
    .coupon-card{
        display: flex;
        min-height: 148px;
        background: #fff;
        border: 1px solid #ffe2cb;
        border-radius: 16px;
        overflow: hidden;
        box-shadow: 0 8px 24px rgba(255, 106, 26, .08);
        transition: transform .18s, box-shadow .18s;
    }
    .coupon-card:hover{
        transform: translateY(-3px);
        box-shadow: 0 14px 32px rgba(255, 106, 26, .14);
    }
    .coupon-left{
        position: relative;
        flex: none;
        width: 168px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 16px 10px;
        color: #fff;
        background: linear-gradient(140deg, #ff9a3d 0%, #ff6a1a 55%, #f04b0c 100%);
    }
    /* 券面中间的小缺口 */
    .coupon-left::before,
    .coupon-left::after{
        content: '';
        position: absolute;
        right: -8px;
        width: 16px;
        height: 16px;
        background: #f5f7fa;
        border-radius: 50%;
    }
    .coupon-left::before{ top: -8px; }
    .coupon-left::after{ bottom: -8px; }
    .coupon-amount{
        font-size: 42px;
        font-weight: 800;
        line-height: 1;
        letter-spacing: -1px;
    }
    .coupon-amount i{
        margin-right: 2px;
        font-size: 20px;
        font-style: normal;
        font-weight: 700;
    }
    .coupon-min{
        font-size: 12.5px;
        opacity: .92;
    }
    .coupon-right{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        padding: 14px 18px 16px;
    }
    .coupon-top{
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .coupon-tag{
        padding: 2px 8px;
        font-size: 11px;
        color: #e85510;
        background: #fff2e6;
        border-radius: 4px;
    }
    .coupon-state{
        margin-left: auto;
        font-size: 11.5px;
        color: #9aa5b1;
    }
    .coupon-state.claimed{
        color: #0f8a4d;
    }
    .coupon-state.expired{
        color: #b0b8c2;
    }
    .coupon-tag.shop{
        color: #2d7ff0;
        background: #eaf3ff;
    }
    .coupon-right h3{
        margin: 8px 0 6px;
        font-size: 15px;
        font-weight: 600;
        color: #1f2a37;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .coupon-code{
        font-size: 12px;
        color: #8b96a3;
    }
    .coupon-code code{
        margin-left: 4px;
        padding: 2px 7px;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: .6px;
        color: #4a5a6a;
        background: #f4f7fb;
        border-radius: 5px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .coupon-btn{
        margin-top: auto;
        height: 34px;
        padding: 0 14px;
        font-size: 13px;
        font-weight: 600;
        font-family: inherit;
        color: #fff;
        background: linear-gradient(135deg, #ff8a3d, #f2550e);
        border: none;
        border-radius: 999px;
        cursor: pointer;
        box-shadow: 0 5px 12px rgba(255, 106, 26, .24);
        transition: transform .15s, box-shadow .15s, background .18s;
    }
    .coupon-btn:hover:not(:disabled){
        transform: translateY(-1px);
        box-shadow: 0 8px 16px rgba(255, 106, 26, .3);
    }
    .coupon-btn.claimed{
        color: #e85510;
        background: #fff2e6;
        border: 1px solid #ffd2ad;
        box-shadow: none;
    }
    .coupon-btn.used{
        color: #9aa5b1;
        background: #f2f4f7;
        box-shadow: none;
        cursor: not-allowed;
    }
    .coupon-btn:disabled{
        opacity: .8;
    }
    /* 已使用整卡置灰 */
    .coupon-card.is-used{
        border-color: #e8ecf2;
        box-shadow: none;
    }
    .coupon-card.is-used .coupon-left{
        background: linear-gradient(140deg, #c9d1da, #aab4bf);
    }
    .coupon-card.is-used .coupon-right h3{
        color: #9aa5b1;
    }
    .coupon-card.is-expired{
        border-color: #e8ecf2;
        box-shadow: none;
    }
    .coupon-card.is-expired .coupon-left{
        background: linear-gradient(140deg, #c9d1da, #aab4bf);
    }
    .coupon-card.is-expired .coupon-right h3{
        color: #9aa5b1;
    }

    .coupons-loading{
        padding: 70px 0;
        text-align: center;
        font-size: 13px;
        color: #8b96a3;
    }
    .coupons-spinner{
        width: 30px;
        height: 30px;
        margin: 0 auto 14px;
        border: 3px solid #e2e9f3;
        border-top-color: #2d8cf0;
        border-radius: 50%;
        animation: coupons-spin .8s linear infinite;
    }
    @keyframes coupons-spin{
        to{ transform: rotate(360deg); }
    }
    .coupons-empty{
        padding: 60px 20px;
        text-align: center;
        background: #fff;
        border: 1px dashed #e2e8f0;
        border-radius: 16px;
        color: #8b96a3;
        font-size: 13.5px;
    }
    .coupons-empty-icon{
        margin-bottom: 10px;
        font-size: 32px;
    }
    .coupons-empty-btn{
        display: inline-block;
        margin-top: 16px;
        padding: 8px 22px;
        font-size: 13px;
        color: #2d8cf0;
        background: #eff6ff;
        border: 1px solid #d6e8fd;
        border-radius: 999px;
    }
    .coupons-tips{
        margin-top: 26px;
        padding: 18px 22px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
    }
    .coupons-tips h4{
        margin-bottom: 8px;
        font-size: 14px;
        color: #1f2a37;
    }
    .coupons-tips p{
        font-size: 12.5px;
        line-height: 2;
        color: #7a8794;
    }
    .coupons-toast{
        position: fixed;
        left: 50%;
        bottom: 90px;
        z-index: 120;
        transform: translateX(-50%);
        max-width: 80vw;
        padding: 10px 22px;
        font-size: 13px;
        color: #fff;
        background: rgba(31, 42, 55, .88);
        border-radius: 999px;
        box-shadow: 0 10px 26px rgba(31, 42, 55, .22);
        white-space: nowrap;
    }
    @media (max-width: 780px){
        .coupons-grid{
            grid-template-columns: 1fr;
            gap: 12px;
        }
        .coupons-page{
            padding: 16px 12px 40px;
        }
    }
    @media (max-width: 420px){
        .coupon-left{
            width: 124px;
        }
        .coupon-amount{
            font-size: 34px;
        }
    }
</style>
