<template>
    <div class="checkout-page">
        <div class="checkout-top">
            <div>
                <router-link to="/cart" class="checkout-back">← 返回购物车</router-link>
                <h1>确认订单</h1>
                <p v-if="shopName">店铺：{{ shopName }} · 请核对收货地址、优惠与支付方式后提交</p>
            </div>
            <div class="checkout-steps">
                <span class="step done">1 购物车</span>
                <i>→</i>
                <span class="step on">2 确认订单</span>
                <i>→</i>
                <span class="step">3 支付 / 等待发货</span>
            </div>
        </div>

        <!-- 购物车为空 -->
        <div class="checkout-empty" v-if="!loadingProducts && !items.length && !submitted">
            <div class="checkout-empty-icon">🛒</div>
            <h2>购物车里没有可结算的商品</h2>
            <p>先去挑几件喜欢的商品，或者返回购物车调整数量</p>
            <div class="checkout-empty-actions">
                <router-link to="/list" class="co-btn primary">去逛逛</router-link>
                <router-link to="/cart" class="co-btn">返回购物车</router-link>
            </div>
        </div>

        <div class="checkout-layout" v-else-if="items.length">
            <div class="checkout-main">
                <!-- 1. 收货地址 -->
                <div class="co-card">
                    <div class="co-card-head">
                        <h2><span class="co-step-no">1</span>收货地址</h2>
                        <button type="button" class="co-link-btn" v-if="!showAddrForm" @click="openAddrForm">
                            + 新增收货地址
                        </button>
                    </div>

                    <div class="co-addr-loading" v-if="addrLoading">地址加载中…</div>
                    <template v-else>
                        <div class="co-addr-list" v-if="addresses.length">
                            <div class="co-addr-item"
                                 v-for="a in addresses" :key="a.id"
                                 :class="{ on: selectedId === a.id }"
                                 @click="selectAddress(a.id)">
                                <span class="co-radio" :class="{ on: selectedId === a.id }"></span>
                                <div class="co-addr-main">
                                    <div class="co-addr-line">
                                        <b>{{ a.recipient }}</b>
                                        <span>{{ a.phone }}</span>
                                        <em v-if="a.isDefault">默认地址</em>
                                    </div>
                                    <div class="co-addr-text">{{ a.address }}</div>
                                </div>
                                <div class="co-addr-ops" @click.stop>
                                    <button type="button" class="co-mini-btn" v-if="!a.isDefault"
                                            :disabled="addrActing === a.id"
                                            @click="setDefaultAddress(a.id)">设为默认</button>
                                    <button type="button" class="co-mini-btn danger"
                                            :disabled="addrActing === a.id"
                                            @click="removeAddress(a.id)">删除</button>
                                </div>
                            </div>
                        </div>
                        <div class="co-addr-empty" v-else>还没有收货地址，请先在下方新增一个</div>

                        <!-- 新增地址表单 -->
                        <div class="co-addr-form" v-if="showAddrForm">
                            <div class="co-form-row">
                                <div class="co-field">
                                    <label>收货人</label>
                                    <input type="text" maxlength="20" v-model="addrForm.recipient"
                                           placeholder="请填写收货人姓名">
                                </div>
                                <div class="co-field">
                                    <label>手机号</label>
                                    <input type="tel" maxlength="11" v-model="addrForm.phone"
                                           placeholder="11 位手机号">
                                </div>
                            </div>
                            <div class="co-field">
                                <label>详细地址</label>
                                <textarea rows="2" maxlength="120" v-model="addrForm.address"
                                          placeholder="省市区 + 街道门牌号，例如：北京市海淀区中关村大街 1 号 3 栋 502"></textarea>
                            </div>
                            <div class="co-form-foot">
                                <label class="co-check">
                                    <input type="checkbox" v-model="addrForm.isDefault"> 设为默认地址
                                </label>
                                <div class="co-form-btns">
                                    <button type="button" class="co-btn" @click="cancelAddrForm">取消</button>
                                    <button type="button" class="co-btn primary"
                                            :disabled="addrSaving"
                                            @click="saveAddress">{{ addrSaving ? '保存中…' : '保存并使用' }}</button>
                                </div>
                            </div>
                        </div>
                        <div class="co-error" v-if="addrError">{{ addrError }}</div>
                    </template>
                </div>

                <!-- 2. 商品清单 -->
                <div class="co-card">
                    <div class="co-card-head">
                        <h2><span class="co-step-no">2</span>商品清单</h2>
                        <span class="co-card-sub">共 {{ preview ? preview.itemCount : totalCount }} 件</span>
                    </div>
                    <div class="co-goods">
                        <div class="co-goods-row" v-for="it in displayItems" :key="it.id">
                            <router-link :to="'/product/' + it.id" class="co-goods-thumb">
                                <img :src="it.image" :alt="it.name" loading="lazy">
                            </router-link>
                            <div class="co-goods-info">
                                <router-link :to="'/product/' + it.id" class="co-goods-name">{{ it.name }}</router-link>
                                <div class="co-goods-meta">
                                    <span>单价 ¥{{ money(it.cost) }}</span>
                                    <span>× {{ it.count }}</span>
                                    <span class="co-goods-stock" v-if="it.stock !== undefined">库存 {{ it.stock }} 件</span>
                                </div>
                            </div>
                            <div class="co-goods-cost">¥{{ money(it.cost * it.count) }}</div>
                        </div>
                    </div>
                </div>

                <!-- 3. 优惠券 -->
                <div class="co-card">
                    <div class="co-card-head">
                        <h2><span class="co-step-no">3</span>优惠券</h2>
                        <router-link to="/coupons" class="co-link-btn">去领券中心 →</router-link>
                    </div>

                    <div class="co-coupon-chips" v-if="availableCoupons.length">
                        <button type="button" class="co-coupon-chip"
                                v-for="c in availableCoupons" :key="c.code"
                                :class="{ on: activeCouponCode === c.code, disabled: goodsAmount < c.minAmount }"
                                @click="pickCoupon(c)">
                            <b>¥{{ c.amount }}</b>
                            <span>满 {{ c.minAmount }} 可用</span>
                            <em v-if="activeCouponCode === c.code">已选</em>
                            <em v-else-if="goodsAmount < c.minAmount">差 ¥{{ money(c.minAmount - goodsAmount) }}</em>
                            <em v-else>{{ c.claimed ? '点击使用' : (c.scope === 'platform' ? '平台券' : c.shopName + '券') }}</em>
                        </button>
                    </div>
                    <div class="co-coupon-empty" v-else>
                        暂无可用优惠券，<router-link to="/coupons">去领券中心看看</router-link>
                    </div>

                    <div class="co-coupon-input">
                        <input type="text" v-model="couponInput" maxlength="24"
                               placeholder="输入优惠码，如 wlgc2401"
                               @keyup.enter="applyCouponCode">
                        <button type="button" class="co-btn" @click="applyCouponCode">使用优惠码</button>
                        <button type="button" class="co-mini-btn" v-if="couponCode" @click="clearCoupon">不使用优惠券</button>
                    </div>
                    <div class="co-coupon-tip" v-if="couponTip">{{ couponTip }}</div>
                    <div class="co-coupon-tip ok" v-else-if="preview && preview.discount > 0">
                        已使用优惠券{{ preview.coupon ? '「' + preview.coupon.code + '」' : '' }}，本单立减 ¥{{ money(preview.discount) }}
                    </div>
                </div>

                <!-- 4. 支付方式 -->
                <div class="co-card">
                    <div class="co-card-head">
                        <h2><span class="co-step-no">4</span>支付方式</h2>
                    </div>
                    <div class="co-pay-list">
                        <div class="co-pay-item" :class="{ on: paymentMethod === 'online' }"
                             @click="paymentMethod = 'online'">
                            <span class="co-radio" :class="{ on: paymentMethod === 'online' }"></span>
                            <div>
                                <b>在线支付</b>
                                <small>提交后订单进入待付款，请在订单页完成模拟支付（超时未支付自动取消）</small>
                            </div>
                        </div>
                        <div class="co-pay-item" :class="{ on: paymentMethod === 'cod' }"
                             @click="paymentMethod = 'cod'">
                            <span class="co-radio" :class="{ on: paymentMethod === 'cod' }"></span>
                            <div>
                                <b>货到付款</b>
                                <small>无需在线支付，下单后直接进入待发货，签收时付款</small>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- 右侧金额明细 -->
            <aside class="checkout-side">
                <div class="co-summary">
                    <div class="co-summary-title">订单金额</div>
                    <div class="co-summary-row">
                        <span>商品件数</span>
                        <b>{{ preview ? preview.itemCount : totalCount }} 件</b>
                    </div>
                    <div class="co-summary-row">
                        <span>商品总额</span>
                        <b>¥{{ money(goodsAmount) }}</b>
                    </div>
                    <div class="co-summary-row">
                        <span>运费 <small>满 {{ freeThreshold }} 包邮</small></span>
                        <b v-if="shippingFee <= 0" class="free">免运费</b>
                        <b v-else>¥{{ money(shippingFee) }}</b>
                    </div>
                    <div class="co-summary-row discount" v-if="discount > 0">
                        <span>优惠券抵扣</span>
                        <b>-¥{{ money(discount) }}</b>
                    </div>
                    <div class="co-summary-divider"></div>
                    <div class="co-summary-total">
                        <span>应付总额</span>
                        <b><i>¥</i>{{ money(payAmount) }}</b>
                    </div>
                    <div class="co-submit-btn" :class="{ disabled: !canSubmit }" @click="submitOrder">
                        {{ submitting ? '提交中…' : '提交订单' }}
                    </div>
                    <div class="co-submit-hint" v-if="submitTip">{{ submitTip }}</div>
                    <div class="co-submit-hint" v-else-if="previewError">{{ previewError }}</div>
                    <div class="co-summary-safe">
                        <span>正品保障</span>
                        <span>退货按商品政策</span>
                        <span>满 ¥{{ freeThreshold }} 包邮</span>
                    </div>
                </div>
            </aside>
        </div>

        <!-- 提交成功过渡 -->
        <div class="checkout-success" v-if="submitted">
            <div class="checkout-success-icon">✓</div>
            <h2>订单提交成功</h2>
            <p v-if="submittedOrder">订单号 {{ submittedOrder.orderNo }} · 实付 ¥{{ money(submittedOrder.payAmount) }}</p>
            <p class="checkout-success-sub" v-if="submittedOrder && submittedOrder.status === 'pending_payment'">
                订单当前为「待付款」，正在前往订单页，请尽快完成支付（超时未支付将自动取消）
            </p>
            <p class="checkout-success-sub" v-else>订单已进入「待发货」，正在前往订单页…</p>
            <router-link to="/orders" class="co-btn primary">查看我的订单</router-link>
        </div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../api';
    import util from '../util';

    export default {
        name: 'checkout',
        data(){
            return {
                loadingProducts: true,
                // 地址簿
                addresses: [],
                selectedId: null,
                addrLoading: false,
                addrActing: null,
                addrError: '',
                showAddrForm: false,
                addrSaving: false,
                addrForm: { recipient: '', phone: '', address: '', isDefault: false },
                // 优惠券
                coupons: [],
                couponCode: '',
                couponInput: '',
                couponTip: '',
                // 支付
                paymentMethod: 'online',
                // 结算预览（金额以服务端为准）
                preview: null,
                previewError: '',
                previewLoading: false,
                // 提交
                submitting: false,
                submitTip: '',
                requestId: '',
                submitted: false,
                submittedOrder: null
            };
        },
        computed: {
            cartList(){
                return this.$store.state.cartList;
            },
            productDict(){
                const dict = {};
                (this.$store.state.productList || []).forEach(p => { dict[p.id] = p; });
                return dict;
            },
            // 购物车里可结算的商品（还存在且有库存）
            items(){
                return this.cartList
                    .filter(it => this.productDict[it.id] && Number(this.productDict[it.id].stock) > 0)
                    .map(it => {
                        const p = this.productDict[it.id];
                        return {
                            id: p.id,
                            name: p.name,
                            image: p.image,
                            cost: p.cost,
                            count: it.count,
                            stock: p.stock
                        };
                    });
            },
            itemsSignature(){
                return this.items.map(it => it.id + ':' + it.count).join('|');
            },
            displayItems(){
                if(this.preview && this.preview.items && this.preview.items.length){
                    return this.preview.items;
                }
                return this.items;
            },
            totalCount(){
                return this.items.reduce((sum, it) => sum + it.count, 0);
            },
            shopName(){
                if(this.preview && this.preview.shopName) return this.preview.shopName;
                const first = this.items[0];
                return first ? (this.productDict[first.id].shopName || '') : '';
            },
            cartSeller(){
                const first = this.items[0];
                return first ? (this.productDict[first.id].seller || '') : '';
            },
            goodsAmount(){
                if(this.preview) return Number(this.preview.goodsAmount) || 0;
                return util.round2(this.items.reduce((sum, it) => sum + Number(it.cost || 0) * it.count, 0));
            },
            shippingFee(){
                if(this.preview) return Number(this.preview.shippingFee) || 0;
                return util.shippingFee(this.goodsAmount);
            },
            discount(){
                return this.preview ? Number(this.preview.discount) || 0 : 0;
            },
            payAmount(){
                if(this.preview) return Number(this.preview.payAmount) || 0;
                return util.round2(Math.max(0, this.goodsAmount - this.discount) + this.shippingFee);
            },
            freeThreshold(){
                return this.preview && this.preview.freeShippingThreshold ? this.preview.freeShippingThreshold : 99;
            },
            // 当前可选的券：已领取、未使用、未过期、适用于当前店铺
            availableCoupons(){
                return this.coupons.filter(c => c.claimed && !c.used && !c.expired && c.usable);
            },
            // 实际生效的券码（校验失效时不再提交）
            activeCouponCode(){
                return this.couponCode && this.preview && this.preview.coupon ? this.couponCode : '';
            },
            selectedAddress(){
                return this.addresses.find(a => a.id === this.selectedId) || null;
            },
            canSubmit(){
                return !this.submitting && !this.submitted
                    && !!this.selectedAddress && this.items.length > 0 && !this.previewLoading;
            }
        },
        watch: {
            // 商品数量变化后重新计算金额
            itemsSignature(){
                if(this.submitted) return;
                this.refreshPreview();
            }
        },
        created(){
            this.requestId = 'co_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
            const q = this.$route.query.coupon;
            if(typeof q === 'string' && q.trim()){
                this.couponCode = q.trim();
                this.couponInput = q.trim();
            }
            const ready = this.$store.state.productLoaded
                ? Promise.resolve()
                : this.$store.dispatch('getProductList');
            ready.then(() => {
                this.loadingProducts = false;
                if(!this.items.length) return;
                this.loadAddresses();
                this.loadCoupons();
                this.refreshPreview();
            });
        },
        methods: {
            money(n){
                return util.money(n);
            },
            loadCoupons(){
                const seller = this.cartSeller;
                return api('/api/coupons?seller=' + encodeURIComponent(seller))
                    .then(result => {
                        if(handleUnauthorized(result)) return;
                        if(result.ok) this.coupons = result.data.coupons || [];
                    })
                    .catch(() => {});
            },
            loadAddresses(selectId){
                this.addrLoading = true;
                return api('/api/addresses')
                    .then(result => {
                        this.addrLoading = false;
                        if(handleUnauthorized(result)) return;
                        if(!result.ok){
                            this.addrError = result.data.message || '地址加载失败';
                            return;
                        }
                        this.addresses = result.data.addresses || [];
                        const wanted = selectId || this.selectedId;
                        const hit = this.addresses.find(a => a.id === wanted);
                        if(hit){
                            this.selectedId = hit.id;
                        }else if(this.addresses.length){
                            const def = this.addresses.find(a => a.isDefault) || this.addresses[0];
                            this.selectedId = def.id;
                        }else{
                            this.selectedId = null;
                            this.showAddrForm = true;
                        }
                    })
                    .catch(() => {
                        this.addrLoading = false;
                        this.addrError = '网络异常，地址加载失败';
                    });
            },
            selectAddress(id){
                this.selectedId = id;
                this.submitTip = '';
            },
            openAddrForm(){
                this.addrError = '';
                this.addrForm = { recipient: '', phone: '', address: '', isDefault: !this.addresses.length };
                this.showAddrForm = true;
            },
            cancelAddrForm(){
                if(this.addrSaving) return;
                this.showAddrForm = false;
                this.addrError = '';
            },
            saveAddress(){
                if(this.addrSaving) return;
                this.addrError = '';
                const recipient = this.addrForm.recipient.trim();
                const phone = this.addrForm.phone.trim();
                const address = this.addrForm.address.trim();
                if(!recipient){ this.addrError = '请填写收货人姓名'; return; }
                if(!/^1[3-9]\d{9}$/.test(phone)){ this.addrError = '请填写正确的 11 位手机号'; return; }
                if(!address){ this.addrError = '请填写详细收货地址'; return; }
                this.addrSaving = true;
                api('/api/addresses', {
                    method: 'POST',
                    body: JSON.stringify({
                        recipient: recipient,
                        phone: phone,
                        address: address,
                        isDefault: !!this.addrForm.isDefault
                    })
                }).then(result => {
                    this.addrSaving = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.addrError = result.data.message || '地址保存失败';
                        return;
                    }
                    const newId = result.data.address && result.data.address.id;
                    this.showAddrForm = false;
                    this.submitTip = '';
                    this.loadAddresses(newId);
                }).catch(() => {
                    this.addrSaving = false;
                    this.addrError = '网络异常，请稍后重试';
                });
            },
            setDefaultAddress(id){
                if(this.addrActing) return;
                this.addrActing = id;
                api('/api/addresses/' + id + '/default', { method: 'PATCH' })
                    .then(result => {
                        this.addrActing = null;
                        if(handleUnauthorized(result)) return;
                        if(!result.ok){
                            this.addrError = result.data.message || '操作失败';
                            return;
                        }
                        return this.loadAddresses(id);
                    })
                    .catch(() => {
                        this.addrActing = null;
                        this.addrError = '网络异常，请稍后重试';
                    });
            },
            removeAddress(id){
                if(this.addrActing) return;
                if(!window.confirm('确定删除这个收货地址吗？')) return;
                this.addrActing = id;
                api('/api/addresses/' + id, { method: 'DELETE' })
                    .then(result => {
                        this.addrActing = null;
                        if(handleUnauthorized(result)) return;
                        if(!result.ok){
                            this.addrError = result.data.message || '删除失败';
                            return;
                        }
                        const wasSelected = this.selectedId === id;
                        return this.loadAddresses(wasSelected ? undefined : this.selectedId);
                    })
                    .catch(() => {
                        this.addrActing = null;
                        this.addrError = '网络异常，请稍后重试';
                    });
            },
            refreshPreview(){
                if(!this.items.length){
                    this.preview = null;
                    return Promise.resolve();
                }
                this.previewLoading = true;
                this.previewError = '';
                const payload = {
                    items: this.items.map(it => ({ id: it.id, count: it.count })),
                    couponCode: this.couponCode || ''
                };
                return api('/api/orders/preview', {
                    method: 'POST',
                    body: JSON.stringify(payload)
                }).then(result => {
                    this.previewLoading = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.previewError = result.data.message || '结算金额计算失败';
                        this.preview = null;
                        return;
                    }
                    this.preview = result.data;
                    if(result.data.couponMessage){
                        this.couponTip = result.data.couponMessage;
                    }else if(result.data.coupon){
                        this.couponTip = '';
                    }else if(this.couponCode){
                        this.couponTip = '';
                    }
                }).catch(() => {
                    this.previewLoading = false;
                    this.previewError = '网络异常，请确认后端服务已启动';
                });
            },
            pickCoupon(c){
                if(this.goodsAmount < c.minAmount) return;
                if(this.couponCode === c.code){
                    this.clearCoupon();
                    return;
                }
                this.couponCode = c.code;
                this.couponInput = c.code;
                this.couponTip = '';
                this.refreshPreview();
            },
            applyCouponCode(){
                const code = this.couponInput.trim();
                if(!code){
                    this.couponTip = '请输入优惠码';
                    return;
                }
                this.couponCode = code;
                this.couponTip = '';
                this.refreshPreview().then(() => {
                    if(this.preview && this.preview.coupon){
                        this.couponInput = this.couponCode;
                    }
                });
            },
            clearCoupon(){
                this.couponCode = '';
                this.couponInput = '';
                this.couponTip = '';
                this.refreshPreview();
            },
            submitOrder(){
                if(this.submitTip && this.submitting) return;
                if(this.submitting || this.submitted) return;
                this.submitTip = '';
                if(!this.items.length){
                    this.submitTip = '购物车里没有可结算的商品';
                    return;
                }
                if(!this.selectedAddress){
                    this.submitTip = '请先选择或新增收货地址';
                    this.showAddrForm = true;
                    return;
                }
                if(this.previewError){
                    this.submitTip = this.previewError;
                    return;
                }
                if(this.previewLoading) return;

                // 若当前券已失效，不提交券码（服务端会按无券结算）
                const coupon = this.activeCouponCode;
                this.submitting = true;
                api('/api/orders', {
                    method: 'POST',
                    body: JSON.stringify({
                        addressId: this.selectedAddress.id,
                        items: this.items.map(it => ({ id: it.id, count: it.count })),
                        couponCode: coupon,
                        paymentMethod: this.paymentMethod,
                        requestId: this.requestId
                    })
                }).then(result => {
                    this.submitting = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.submitTip = result.data.message || '下单失败，请稍后重试';
                        // 库存 / 优惠等变化时刷新预览与商品
                        this.$store.dispatch('getProductList');
                        this.refreshPreview();
                        return;
                    }
                    this.submitted = true;
                    this.submittedOrder = result.data.order || null;
                    this.$store.commit('emptyCart');
                    setTimeout(() => {
                        this.$router.push('/orders');
                    }, 1400);
                }).catch(() => {
                    this.submitting = false;
                    this.submitTip = '网络异常，请确认后端服务已启动（可再次点击提交，不会重复下单）';
                });
            }
        }
    };
</script>

<style scoped>
    .checkout-page{
        max-width: 1240px;
        margin: 0 auto;
        padding: 24px 20px 60px;
    }
    .checkout-top{
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 18px;
    }
    .checkout-back{
        display: inline-block;
        margin-bottom: 8px;
        font-size: 13px;
        color: #8b96a3;
    }
    .checkout-back:hover{ color: #2d8cf0; }
    .checkout-top h1{
        font-size: 26px;
        font-weight: 700;
        color: #1f2a37;
    }
    .checkout-top p{
        margin-top: 6px;
        font-size: 13px;
        color: #8b96a3;
    }
    .checkout-steps{
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 12.5px;
        color: #9aa5b1;
    }
    .checkout-steps .step{
        padding: 5px 12px;
        background: #fff;
        border: 1px solid #e5eaf1;
        border-radius: 999px;
    }
    .checkout-steps .step.done{ color: #0f8a4d; border-color: #cdecdc; background: #eefaf2; }
    .checkout-steps .step.on{ color: #fff; background: #2d8cf0; border-color: #2d8cf0; font-weight: 600; }
    .checkout-steps i{ font-style: normal; color: #c3ccd6; }
    .checkout-layout{
        display: flex;
        align-items: flex-start;
        gap: 20px;
    }
    .checkout-main{
        flex: 1;
        min-width: 0;
    }
    .checkout-side{
        flex: none;
        width: 330px;
        position: sticky;
        top: 84px;
    }
    .co-card{
        margin-bottom: 16px;
        padding: 20px 22px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
        box-shadow: 0 2px 10px rgba(31,42,55,.03);
    }
    .co-card-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 14px;
    }
    .co-card-head h2{
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 16px;
        font-weight: 600;
        color: #1f2a37;
    }
    .co-step-no{
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        font-size: 12px;
        font-weight: 700;
        color: #fff;
        background: #2d8cf0;
        border-radius: 50%;
    }
    .co-card-sub{ font-size: 12.5px; color: #8b96a3; }
    .co-link-btn{
        padding: 0;
        font-size: 13px;
        color: #2d8cf0;
        background: none;
        border: none;
        cursor: pointer;
    }
    .co-link-btn:hover{ text-decoration: underline; }
    /* 地址 */
    .co-addr-loading,
    .co-addr-empty{
        padding: 16px 0;
        font-size: 13px;
        color: #8b96a3;
    }
    .co-addr-list{ display: flex; flex-direction: column; gap: 10px; }
    .co-addr-item{
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px 14px;
        border: 1px solid #e5eaf1;
        border-radius: 12px;
        cursor: pointer;
        transition: border-color .18s, background .18s;
    }
    .co-addr-item:hover{ border-color: #bcdcff; }
    .co-addr-item.on{ border-color: #2d8cf0; background: #f5faff; box-shadow: 0 0 0 3px rgba(45,140,240,.08); }
    .co-radio{
        flex: none;
        width: 16px;
        height: 16px;
        margin-top: 2px;
        border: 1.5px solid #c3ccd6;
        border-radius: 50%;
        position: relative;
        box-sizing: border-box;
    }
    .co-radio.on{ border-color: #2d8cf0; }
    .co-radio.on::after{
        content: '';
        position: absolute;
        left: 3px;
        top: 3px;
        width: 7px;
        height: 7px;
        background: #2d8cf0;
        border-radius: 50%;
    }
    .co-addr-main{ flex: 1; min-width: 0; }
    .co-addr-line{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        font-size: 14px;
        color: #1f2a37;
    }
    .co-addr-line b{ font-weight: 600; }
    .co-addr-line span{ color: #5c6b77; font-size: 13px; }
    .co-addr-line em{
        font-style: normal;
        padding: 1px 8px;
        font-size: 11px;
        color: #d94e08;
        background: #fff2e6;
        border-radius: 999px;
    }
    .co-addr-text{
        margin-top: 5px;
        font-size: 13px;
        line-height: 1.6;
        color: #5c6b77;
        word-break: break-word;
    }
    .co-addr-ops{ display: flex; gap: 6px; flex: none; }
    .co-mini-btn{
        padding: 4px 10px;
        font-size: 12px;
        color: #2d8cf0;
        background: #fff;
        border: 1px solid #d6e6fb;
        border-radius: 999px;
        cursor: pointer;
        transition: all .18s;
    }
    .co-mini-btn:hover{ background: #eff6ff; }
    .co-mini-btn.danger{ color: #e4393c; border-color: #fbd5d3; }
    .co-mini-btn.danger:hover{ background: #fff5f5; }
    .co-mini-btn:disabled{ opacity: .5; cursor: not-allowed; }
    .co-addr-form{
        margin-top: 14px;
        padding: 16px;
        background: #f8fafc;
        border: 1px dashed #d6e0eb;
        border-radius: 12px;
    }
    .co-form-row{ display: flex; gap: 12px; }
    .co-field{ flex: 1; min-width: 0; margin-bottom: 10px; }
    .co-field label{
        display: block;
        margin-bottom: 5px;
        font-size: 12.5px;
        color: #5c6b77;
    }
    .co-field input,
    .co-field textarea{
        width: 100%;
        padding: 9px 12px;
        font-family: inherit;
        font-size: 13.5px;
        color: #1f2a37;
        background: #fff;
        border: 1px solid #dfe6ee;
        border-radius: 8px;
        outline: none;
        box-sizing: border-box;
        transition: border-color .18s, box-shadow .18s;
    }
    .co-field input:focus,
    .co-field textarea:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.1);
    }
    .co-form-foot{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
    }
    .co-check{
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        color: #5c6b77;
        cursor: pointer;
    }
    .co-form-btns{ display: flex; gap: 8px; }
    .co-error{
        margin-top: 10px;
        font-size: 13px;
        color: #e4393c;
    }
    .co-btn{
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 36px;
        padding: 0 18px;
        font-size: 13px;
        font-weight: 600;
        font-family: inherit;
        color: #4a5a6a;
        background: #fff;
        border: 1px solid #dfe6ee;
        border-radius: 999px;
        cursor: pointer;
        transition: all .18s;
    }
    .co-btn:hover{ border-color: #2d8cf0; color: #2d8cf0; }
    .co-btn.primary{
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0, #4aa3ff);
        border-color: transparent;
        box-shadow: 0 6px 14px rgba(45,140,240,.24);
    }
    .co-btn.primary:hover{ filter: brightness(1.04); color: #fff; }
    .co-btn:disabled{ opacity: .55; cursor: not-allowed; }
    /* 商品 */
    .co-goods-row{
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 0;
        border-bottom: 1px dashed #eef1f5;
    }
    .co-goods-row:last-child{ border-bottom: none; padding-bottom: 0; }
    .co-goods-row:first-child{ padding-top: 0; }
    .co-goods-thumb{
        flex: none;
        width: 64px;
        height: 64px;
        background: #fff;
        border: 1px solid #f0f3f7;
        border-radius: 10px;
        overflow: hidden;
    }
    .co-goods-thumb img{
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 6px;
        box-sizing: border-box;
    }
    .co-goods-info{ flex: 1; min-width: 0; }
    .co-goods-name{
        display: block;
        font-size: 14px;
        font-weight: 600;
        color: #1f2a37;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .co-goods-name:hover{ color: #2d8cf0; }
    .co-goods-meta{
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        margin-top: 6px;
        font-size: 12.5px;
        color: #8b96a3;
    }
    .co-goods-stock{ color: #0f8a4d; }
    .co-goods-cost{
        flex: none;
        font-size: 15px;
        font-weight: 700;
        color: #e4393c;
    }
    /* 优惠券 */
    .co-coupon-chips{
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 12px;
    }
    .co-coupon-chip{
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 12px;
        font-family: inherit;
        background: #fff8f6;
        border: 1px solid #ffd9cf;
        border-radius: 10px;
        cursor: pointer;
        transition: all .18s;
    }
    .co-coupon-chip b{ font-size: 15px; color: #e4393c; }
    .co-coupon-chip span{ font-size: 12px; color: #8b96a3; }
    .co-coupon-chip em{ font-style: normal; font-size: 11.5px; color: #d94e08; }
    .co-coupon-chip.on{ border-color: #e4393c; background: #fff1ee; box-shadow: 0 0 0 3px rgba(228,57,60,.08); }
    .co-coupon-chip.disabled{ opacity: .55; cursor: not-allowed; }
    .co-coupon-empty{ font-size: 13px; color: #8b96a3; margin-bottom: 12px; }
    .co-coupon-empty a{ color: #2d8cf0; }
    .co-coupon-input{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
    }
    .co-coupon-input input{
        flex: 1;
        min-width: 180px;
        height: 36px;
        padding: 0 12px;
        font-family: inherit;
        font-size: 13px;
        color: #1f2a37;
        border: 1px solid #dfe6ee;
        border-radius: 10px;
        outline: none;
        box-sizing: border-box;
    }
    .co-coupon-input input:focus{ border-color: #2d8cf0; box-shadow: 0 0 0 3px rgba(45,140,240,.1); }
    .co-coupon-tip{
        margin-top: 10px;
        font-size: 12.5px;
        color: #d94e08;
    }
    .co-coupon-tip.ok{ color: #0f8a4d; }
    /* 支付方式 */
    .co-pay-list{ display: flex; gap: 12px; flex-wrap: wrap; }
    .co-pay-item{
        flex: 1;
        min-width: 200px;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px 14px;
        border: 1px solid #e5eaf1;
        border-radius: 12px;
        cursor: pointer;
        transition: all .18s;
    }
    .co-pay-item.on{ border-color: #2d8cf0; background: #f5faff; box-shadow: 0 0 0 3px rgba(45,140,240,.08); }
    .co-pay-item b{ display: block; font-size: 14px; color: #1f2a37; }
    .co-pay-item small{ display: block; margin-top: 4px; font-size: 12px; color: #8b96a3; line-height: 1.5; }
    /* 金额明细 */
    .co-summary{
        padding: 20px 22px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
        box-shadow: 0 10px 28px rgba(31,42,55,.06);
    }
    .co-summary-title{
        font-size: 16px;
        font-weight: 700;
        color: #1f2a37;
        margin-bottom: 14px;
    }
    .co-summary-row{
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 11px;
        font-size: 13.5px;
        color: #5c6b77;
    }
    .co-summary-row small{ margin-left: 4px; font-size: 11.5px; color: #9aa5b1; }
    .co-summary-row b{ color: #1f2a37; font-weight: 600; }
    .co-summary-row b.free{ color: #0f8a4d; }
    .co-summary-row.discount b{ color: #e4393c; }
    .co-summary-divider{
        height: 1px;
        margin: 6px 0 14px;
        background: #eef1f5;
    }
    .co-summary-total{
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin-bottom: 16px;
    }
    .co-summary-total span{ font-size: 14px; color: #1f2a37; font-weight: 600; }
    .co-summary-total b{ font-size: 28px; font-weight: 700; color: #e4393c; }
    .co-summary-total i{ font-size: 15px; font-style: normal; margin-right: 2px; }
    .co-submit-btn{
        height: 46px;
        line-height: 46px;
        text-align: center;
        font-size: 15px;
        font-weight: 600;
        letter-spacing: 1px;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45 0%, #f5622b 100%);
        border-radius: 12px;
        cursor: pointer;
        box-shadow: 0 10px 20px rgba(245,98,43,.24);
        transition: filter .18s, transform .12s;
    }
    .co-submit-btn:hover{ filter: brightness(1.04); }
    .co-submit-btn:active{ transform: translateY(1px); }
    .co-submit-btn.disabled{
        background: #c3ccd6;
        box-shadow: none;
        cursor: not-allowed;
    }
    .co-submit-hint{
        margin-top: 10px;
        font-size: 12.5px;
        color: #e4393c;
        text-align: center;
    }
    .co-summary-safe{
        display: flex;
        justify-content: space-between;
        gap: 6px;
        margin-top: 14px;
        padding-top: 12px;
        border-top: 1px dashed #eef1f5;
        font-size: 11.5px;
        color: #9aa5b1;
    }
    /* 空状态 / 成功 */
    .checkout-empty,
    .checkout-success{
        padding: 60px 24px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 18px;
        text-align: center;
    }
    .checkout-empty-icon{ font-size: 40px; margin-bottom: 12px; }
    .checkout-empty h2,
    .checkout-success h2{ font-size: 19px; color: #1f2a37; margin-bottom: 8px; }
    .checkout-empty p,
    .checkout-success p{ font-size: 13px; color: #8b96a3; margin-bottom: 18px; }
    .checkout-empty-actions{ display: inline-flex; gap: 10px; }
    .checkout-success-icon{
        width: 56px;
        height: 56px;
        margin: 0 auto 14px;
        line-height: 56px;
        font-size: 28px;
        font-weight: 700;
        color: #fff;
        background: linear-gradient(135deg, #2fbf71, #14a074);
        border-radius: 50%;
    }
    @media (max-width: 900px){
        .checkout-layout{ flex-direction: column; }
        .checkout-side{ width: 100%; position: static; }
        .co-form-row{ flex-direction: column; gap: 0; }
        .co-addr-item{ flex-wrap: wrap; }
        .co-addr-ops{ width: 100%; padding-left: 26px; }
    }
    @media (max-width: 560px){
        .checkout-page{ padding: 16px 12px 90px; }
        .co-card{ padding: 16px 14px; }
        .checkout-steps{ display: none; }
        .co-coupon-input input{ min-width: 0; flex: 1 1 100%; }
    }
</style>
