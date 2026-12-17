<template>
    <div class="cart-page">
        <!-- 页面标题栏 -->
        <div class="cart-top">
            <div class="cart-top-left">
                <h1>购物车</h1>
                <span class="cart-top-count" v-if="validCartList.length">共 {{ countAll }} 件商品</span>
            </div>
            <div class="cart-top-right">
                <span class="cart-live" v-if="stockUpdatedText">
                    <i class="cart-live-dot"></i>
                    库存每 {{ stockRefreshLabel }}自动更新 · 上次 {{ stockUpdatedText }}
                </span>
                <router-link to="/list" class="cart-top-link">继续逛逛 →</router-link>
            </div>
        </div>

        <!-- 空购物车 -->
        <div class="cart-empty-state" v-if="!validCartList.length && !soldOutList.length">
            <div class="cart-empty-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"
                     stroke-linecap="round" stroke-linejoin="round">
                    <path d="M2.5 3.5h2.8l2.3 11.2h11.2l2-8H6.2"></path>
                    <circle cx="9" cy="20" r="1.4"></circle>
                    <circle cx="18" cy="20" r="1.4"></circle>
                </svg>
            </div>
            <h2>购物车还是空的</h2>
            <p>去挑几件喜欢的商品，加入购物车后这里会实时显示库存和可用优惠</p>
            <div class="cart-empty-actions">
                <router-link to="/list" class="cart-empty-btn primary">去逛逛</router-link>
                <router-link to="/coupons" class="cart-empty-btn">领券中心</router-link>
            </div>
        </div>

        <div class="cart-layout" v-else>
            <!-- 左侧：商品、凑单、优惠券、收货信息 -->
            <div class="cart-main">
                <!-- 店铺条 -->
                <div class="cart-shop" v-if="validCartList.length">
                    <span class="cart-shop-tag">店铺</span>
                    <b class="cart-shop-name">{{ cartShopName }}</b>
                    <span class="cart-shop-note">购物车一次只能放同一家店铺的商品</span>
                    <span class="cart-shop-clear" @click="showClearConfirm = true">清空购物车</span>
                </div>

                <!-- 商品清单 -->
                <div class="cart-card cart-list" v-if="validCartList.length">
                    <div class="cart-list-head">
                        <div>商品信息</div>
                        <div class="ta-c">单价</div>
                        <div class="ta-c">数量</div>
                        <div class="ta-c">小计</div>
                        <div class="ta-c">操作</div>
                    </div>
                    <div class="cart-row" v-for="item in validCartList" :key="item.id">
                        <div class="cart-info">
                            <router-link :to="'/product/' + item.id" class="cart-thumb">
                                <img :src="productDictList[item.id].image"
                                     :alt="productDictList[item.id].name">
                            </router-link>
                            <div class="cart-meta">
                                <router-link :to="'/product/' + item.id"
                                             class="cart-name">{{ productDictList[item.id].name }}</router-link>
                                <div class="cart-tags">
                                    <span v-if="productDictList[item.id].brand">{{ productDictList[item.id].brand }}</span>
                                    <span v-if="productDictList[item.id].color">{{ productDictList[item.id].color }}</span>
                                </div>
                                <div class="cart-stock"
                                     :class="{ low: productDictList[item.id].stock <= 5, warn: item.count >= productDictList[item.id].stock }">
                                    库存 {{ productDictList[item.id].stock }} 件
                                    <em v-if="item.count >= productDictList[item.id].stock">已达库存上限</em>
                                    <em v-else-if="productDictList[item.id].stock <= 5">库存紧张</em>
                                </div>
                            </div>
                        </div>
                        <div class="cart-price">￥{{ productDictList[item.id].cost }}</div>
                        <div class="cart-count">
                            <div class="cart-stepper">
                                <button type="button"
                                        :class="{ disabled: item.count <= 1 }"
                                        @click="handleCount(item.id, -1)">−</button>
                                <span>{{ item.count }}</span>
                                <button type="button"
                                        :class="{ disabled: item.count >= productDictList[item.id].stock }"
                                        @click="handleCount(item.id, 1)">+</button>
                            </div>
                        </div>
                        <div class="cart-cost">￥{{ productDictList[item.id].cost * item.count }}</div>
                        <div class="cart-delete">
                            <span class="cart-del-btn" @click="handleDelete(item.id)">删除</span>
                        </div>
                    </div>
                </div>

                <div class="cart-stock-tip" v-if="stockTip">{{ stockTip }}</div>

                <!-- 已售罄商品（不参与结算） -->
                <div class="cart-card cart-soldout" v-if="soldOutList.length">
                    <div class="cart-soldout-head">以下商品暂时售罄，不参与结算</div>
                    <div class="cart-soldout-row" v-for="item in soldOutList" :key="'so-' + item.id">
                        <img :src="productDictList[item.id].image"
                             :alt="productDictList[item.id].name">
                        <div class="cart-soldout-meta">
                            <b>{{ productDictList[item.id].name }}</b>
                            <span>库存 0 件 · 等待补货</span>
                        </div>
                        <span class="cart-del-btn" @click="handleDelete(item.id)">移除</span>
                    </div>
                </div>

                <!-- 凑单提示：离优惠券门槛还差多少 + 同店凑单推荐 -->
                <div class="cart-card cart-addon" v-if="validCartList.length && focusCoupon && gap > 0">
                    <div class="cart-addon-head">
                        <div class="cart-addon-copy">
                            <b>再买 <em>￥{{ gap }}</em> 即可使用「满 {{ focusCoupon.minAmount }} 减 {{ focusCoupon.amount }}」</b>
                            <small v-if="!focusCoupon.claimed">
                                该券还没领取，<router-link to="/coupons">去领券中心领取 →</router-link>
                            </small>
                            <small v-else>优惠券已领取，凑够门槛后可直接使用</small>
                        </div>
                        <div class="cart-addon-progress">
                            <span>已凑 ￥{{ costAll }} / ￥{{ focusCoupon.minAmount }}</span>
                            <div class="cart-addon-bar"><i :style="{ width: addonProgress + '%' }"></i></div>
                        </div>
                    </div>
                    <div class="cart-addon-list" v-if="recommendList.length">
                        <div class="cart-addon-item" v-for="p in recommendList" :key="p.id">
                            <router-link :to="'/product/' + p.id" class="cart-addon-thumb">
                                <img :src="p.image" :alt="p.name">
                            </router-link>
                            <div class="cart-addon-info">
                                <b>{{ p.name }}</b>
                                <span>￥{{ p.cost }}
                                    <em v-if="p.cost >= gap">刚好凑够</em>
                                    <em v-else>还差 ￥{{ gap - p.cost }}</em>
                                </span>
                                <small class="cart-addon-stock">库存 {{ p.stock }} 件</small>
                            </div>
                            <button type="button" class="cart-addon-btn" @click="handleAddonAdd(p)">加入购物车</button>
                        </div>
                    </div>
                    <div class="cart-addon-empty" v-else>当前店铺暂时没有可凑单的在售商品</div>
                </div>

                <!-- 优惠券 -->
                <div class="cart-card cart-coupon-card" v-if="validCartList.length">
                    <div class="cart-card-title">优惠券</div>

                    <!-- 门槛已满足提示 -->
                    <div class="cart-coupon-banner" v-if="focusCoupon && gap <= 0">
                        <span class="cart-coupon-banner-text">
                            已满足「满 {{ focusCoupon.minAmount }} 减 {{ focusCoupon.amount }}」使用门槛
                        </span>
                        <button type="button" class="cart-coupon-banner-btn"
                                v-if="focusCoupon.claimed && appliedCode !== focusCoupon.code"
                                @click="useCoupon(focusCoupon)">立即使用</button>
                        <router-link to="/coupons" class="cart-coupon-banner-btn"
                                      v-else-if="!focusCoupon.claimed">去领取</router-link>
                        <span class="cart-coupon-banner-ok"
                              v-else-if="appliedCode === focusCoupon.code">已使用，本单省 ￥{{ promotion }}</span>
                    </div>

                    <!-- 已领取的优惠券 -->
                    <div class="cart-my-coupons" v-if="myCoupons.length">
                        <span class="cart-my-label">我的优惠券</span>
                        <div class="cart-my-list">
                            <button type="button" class="cart-coupon-chip"
                                    v-for="c in myCoupons" :key="c.code"
                                    :class="{ on: appliedCode === c.code, disabled: costAll < c.minAmount }"
                                    @click="useCoupon(c)">
                                <b>￥{{ c.amount }}</b>
                                <span>满 {{ c.minAmount }} 可用</span>
                                <em v-if="appliedCode === c.code">已使用</em>
                                <em v-else-if="costAll < c.minAmount">差 ￥{{ c.minAmount - costAll }}</em>
                                <em v-else>点击使用</em>
                            </button>
                        </div>
                    </div>
                    <div class="cart-my-coupons cart-my-empty" v-else>
                        <span class="cart-my-label">我的优惠券</span>
                        <div class="cart-my-list">
                            <span class="cart-my-empty-text">还没有已领取的优惠券</span>
                            <router-link to="/coupons" class="cart-my-more">去领券中心 →</router-link>
                        </div>
                    </div>

                    <!-- 手动输入优惠码 -->
                    <div class="cart-promotion">
                        <span class="cart-promotion-label">使用优惠码</span>
                        <input type="text"
                               v-model="promotionCode"
                               :disabled="!!appliedCode"
                               placeholder="输入优惠码，如 wlgc2401">
                        <button type="button" class="cart-control-promotion"
                                v-if="!appliedCode"
                                @click="handleCheckCode">验证</button>
                        <button type="button" class="cart-control-cancel"
                                v-else
                                @click="handleCancelCoupon">取消使用</button>
                        <span class="cart-promotion-tip"
                              :class="{ ok: !!appliedCode }"
                              v-if="promotionTip">{{ promotionTip }}</span>
                    </div>
                </div>

                <!-- 下一步：确认订单 -->
                <div class="cart-card cart-next-card" v-if="validCartList.length">
                    <div class="cart-next-icon">📍</div>
                    <div class="cart-next-text">
                        <b>收货地址与支付方式在下一步选择</b>
                        <span>点击「去结算」进入确认订单页，可从地址簿选择地址、使用优惠券并选择在线支付（下单后待付款，可在订单页完成模拟支付）或货到付款。</span>
                    </div>
                    <button type="button" class="cart-next-btn" @click="handleOrder">去确认订单 →</button>
                </div>
            </div>

            <!-- 右侧：订单摘要 -->
            <aside class="cart-side" v-if="validCartList.length">
                <div class="cart-summary">
                    <div class="cart-summary-title">订单摘要</div>
                    <div class="cart-summary-row">
                        <span>商品件数</span>
                        <b>{{ countAll }} 件</b>
                    </div>
                    <div class="cart-summary-row">
                        <span>商品总额</span>
                        <b>￥{{ costAll }}</b>
                    </div>
                    <div class="cart-summary-row">
                        <span>运费 <small class="cart-free-note">满 99 包邮</small></span>
                        <b v-if="shippingFee <= 0" class="free">免运费</b>
                        <b v-else>¥{{ money(shippingFee) }}</b>
                    </div>
                    <div class="cart-summary-row discount" v-if="promotion">
                        <span>优惠券抵扣</span>
                        <b>-￥{{ money(promotion) }}</b>
                    </div>
                    <div class="cart-summary-divider"></div>
                    <div class="cart-summary-total">
                        <span>应付总额</span>
                        <b><i>￥</i>{{ money(totalPay) }}</b>
                    </div>
                    <div class="cart-order-btn"
                         :class="{ disabled: !canSubmit }"
                         @click="handleOrder">{{ hasStockIssue ? '请先调整库存不足的商品' : '去结算' }}</div>
                    <div class="cart-order-hint" v-if="hasStockIssue">部分商品库存不足，请调整数量</div>
                    <div class="cart-order-hint" v-else>下一步选择收货地址与支付方式</div>
                    <div class="cart-order-tip" v-if="orderTip">{{ orderTip }}</div>
                    <div class="cart-summary-safe">
                        <span>正品保障</span>
                        <span>退货按商品政策</span>
                        <span>库存实时同步</span>
                    </div>
                </div>
            </aside>
        </div>

        <!-- 清空购物车确认弹窗 -->
        <div class="cart-mask" v-if="showClearConfirm" @click.self="showClearConfirm = false">
            <div class="cart-dialog">
                <div class="cart-dialog-title">清空购物车</div>
                <div class="cart-dialog-body">确定清空购物车里的全部商品吗？</div>
                <div class="cart-dialog-foot">
                    <button type="button" class="cart-dialog-btn" @click="showClearConfirm = false">取消</button>
                    <button type="button" class="cart-dialog-btn danger" @click="handleClearCart">确认清空</button>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../api';
    import util from '../util';
    export default {
        name: "cart",
        data(){
            return {
                promotion: 0,
                promotionCode: '',
                // 收货信息（下单必填）
                recipient: '',
                phone: '',
                address: '',
                recipientError: '',
                phoneError: '',
                addressError: '',
                // 已生效的优惠券码（为空表示未使用优惠）
                appliedCode: '',
                promotionTip: '',
                // 下单请求进行中 / 下单失败提示
                submitting: false,
                orderTip: '',
                // 领券中心的券（含当前账号领取 / 使用状态）
                allCoupons: [],
                // 库存变化后被自动调整数量的提示
                stockTip: '',
                stockTipTimer: null,
                // 清空购物车确认弹窗
                showClearConfirm: false
            }
        },
        created(){
            // 商品信息来自服务端（购物车只存商品 id 和数量）
            if(!this.$store.state.productLoaded){
                this.$store.dispatch('getProductList').then(() => this.loadCoupons());
            }else{
                this.loadCoupons();
            }
            // 记住上次填过的收货信息，下次进来自动带出（按账号区分）
            const key = 'address:' + (this.$store.state.username || '');
            this.recipient = window.localStorage.getItem('recipient:' + (this.$store.state.username || '')) || '';
            this.phone = window.localStorage.getItem('phone:' + (this.$store.state.username || '')) || '';
            this.address = window.localStorage.getItem(key) || '';
        },
        beforeDestroy(){
            if(this.stockTipTimer) clearTimeout(this.stockTipTimer);
        },
        computed: {
            //购物车原始数据（Vuex 中保存的是商品 id + 数量）
            cartList(){
                return this.$store.state.cartList;
            },
            //设置字典对象，方便查询
            productDictList(){
                const dict = {};
                this.$store.state.productList.forEach(item => {
                    dict[item.id] = item;
                });
                return dict;
            },
            //购物车里还存在的商品（过滤掉已下架 / 已删除的商品）
            cartItems(){
                return this.cartList.filter(item => !!this.productDictList[item.id]);
            },
            //有效购物车：有库存、可结算的商品
            validCartList(){
                return this.cartItems.filter(item => Number(this.productDictList[item.id].stock) > 0);
            },
            //已售罄商品：保留在购物车里提示，但不参与结算
            soldOutList(){
                return this.cartItems.filter(item => Number(this.productDictList[item.id].stock) <= 0);
            },
            //当前购物车所属店铺名称
            cartShopName(){
                const first = this.validCartList[0] || this.cartItems[0];
                if(!first) return '';
                const p = this.productDictList[first.id];
                return p.shopName || p.seller || '';
            },
            //购物车商品总数（只统计可结算的商品）
            countAll(){
                let count = 0;
                this.validCartList.forEach(item => {
                    count += item.count;
                });
                return count;
            },
            //购物车商品总价
            costAll(){
                let cost = 0;
                this.validCartList.forEach(item => {
                    cost += this.productDictList[item.id].cost * item.count;
                });
                return cost;
            },
            //运费（满 99 包邮，否则 10 元，与后端一致）
            shippingFee(){
                return util.shippingFee(this.costAll);
            },
            //商品总额扣除优惠后 + 运费
            totalPay(){
                return util.round2(Math.max(0, this.costAll - this.promotion) + this.shippingFee);
            },
            // 收货信息是否填完整（仅作保留字段，结算改到确认订单页填写）
            addressReady(){
                return !!this.recipient.trim()
                    && /^1[3-9]\d{9}$/.test(this.phone.trim())
                    && !!this.address.trim();
            },
            // 是否存在数量超过库存的商品
            hasStockIssue(){
                return this.validCartList.some(item =>
                    item.count > Number(this.productDictList[item.id].stock)
                );
            },
            // 结算按钮是否可点（跳到确认订单页继续选择地址与支付方式）
            canSubmit(){
                return !this.submitting && !this.hasStockIssue && this.validCartList.length > 0;
            },
            // 购物车商品所属卖家账号
            cartSeller(){
                const first = this.validCartList[0] || this.cartItems[0];
                return first ? (this.productDictList[first.id].seller || '') : '';
            },
            // 已领取但还没使用的券（只保留未过期、适用于当前店铺的券）
            myCoupons(){
                return this.allCoupons.filter(c => c.claimed && !c.used && !c.expired && c.usable);
            },
            // 当前主推的券：已领取的优先，其次门槛最高 / 面额最大的启用券
            focusCoupon(){
                const available = this.allCoupons.filter(c => !c.used && !c.expired && c.usable);
                if(!available.length) return null;
                const mine = available.filter(c => c.claimed);
                const pool = mine.length ? mine : available;
                return pool.slice().sort((a, b) =>
                    (b.minAmount - a.minAmount) || (b.amount - a.amount)
                )[0];
            },
            // 离主推券门槛还差多少
            gap(){
                if(!this.focusCoupon) return 0;
                return Math.max(0, Math.ceil(this.focusCoupon.minAmount - this.costAll));
            },
            // 凑单进度条百分比
            addonProgress(){
                if(!this.focusCoupon || !this.focusCoupon.minAmount) return 0;
                return Math.min(100, Math.round(this.costAll / this.focusCoupon.minAmount * 100));
            },
            // 同店凑单推荐：优先刚好凑够的，再用低价品补位
            recommendList(){
                if(!this.focusCoupon || this.gap <= 0 || !this.validCartList.length) return [];
                const inCart = {};
                this.validCartList.forEach(item => { inCart[item.id] = true; });
                const candidates = this.$store.state.productList.filter(p =>
                    p.seller === this.cartSeller && p.stock > 0 && !inCart[p.id]
                );
                if(!candidates.length) return [];
                const canFill = candidates
                    .filter(p => p.cost >= this.gap)
                    .sort((a, b) => a.cost - b.cost)
                    .slice(0, 3);
                // 没有单件能直接补齐差额时，优先展示价格更接近差额的商品，凑单更有效
                const cheap = candidates
                    .filter(p => p.cost < this.gap)
                    .sort((a, b) => b.cost - a.cost)
                    .slice(0, 2);
                return canFill.concat(cheap).slice(0, 4);
            },
            // 库存刷新信息：上次更新时间（HH:mm:ss）与间隔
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
            // 商品库存签名：库存变化时触发数量校正
            stockSignature(){
                return this.cartList.map(item => {
                    const p = this.productDictList[item.id];
                    return item.id + ':' + (p ? p.stock : 0);
                }).join('|');
            }
        },
        watch: {
            // 店铺变化后重新加载该店可用的优惠券
            cartSeller(){
                this.loadCoupons();
                if(this.appliedCode){
                    this.handleCancelCoupon();
                }
            },
            // 服务端定时刷新库存后，若购物车数量超过新库存，自动下调到不超过库存
            stockSignature(){
                let changedName = '';
                this.validCartList.forEach(item => {
                    const p = this.productDictList[item.id];
                    const stock = Number(p.stock) || 0;
                    if(stock > 0 && item.count > stock){
                        this.$store.commit('editCartCount', {
                            id: item.id,
                            count: stock - item.count
                        });
                        changedName = p.name;
                    }
                });
                if(changedName){
                    this.stockTip = '库存发生变化，「' + changedName + '」的数量已自动调整为不超过当前库存';
                    if(this.stockTipTimer) clearTimeout(this.stockTipTimer);
                    this.stockTipTimer = setTimeout(() => { this.stockTip = ''; }, 4000);
                }
            },
            // 数量减少导致总价低于已用优惠券门槛时，自动取消优惠
            costAll(val){
                if(!this.appliedCode) return;
                const applied = this.allCoupons.find(c => c.code === this.appliedCode);
                if(applied && val < applied.minAmount){
                    this.promotion = 0;
                    this.appliedCode = '';
                    this.promotionCode = '';
                    this.promotionTip = '商品总额已低于门槛，优惠券已自动取消';
                }
            }
        },
        methods: {
            money(n){
                return util.money(n);
            },
            // 加载领券中心数据（含领取 / 使用状态，只保留当前店铺可用的券）
            loadCoupons(){
                const seller = this.cartSeller || '';
                return api('/api/coupons?seller=' + encodeURIComponent(seller))
                    .then(result => {
                        if(handleUnauthorized(result)) return;
                        if(result.ok) this.allCoupons = result.data.coupons || [];
                    })
                    .catch(() => {});
            },
            // 点击「我的优惠券」里的券：已用则取消，未达门槛给提示，达标则校验并使用
            useCoupon(c){
                if(this.appliedCode === c.code){
                    this.handleCancelCoupon();
                    return;
                }
                if(c.expired){
                    this.promotionTip = '该优惠券已过期';
                    return;
                }
                if(!c.usable){
                    this.promotionTip = '该优惠券仅限「' + (c.shopName || '其他店铺') + '」的商品使用';
                    return;
                }
                if(this.costAll < c.minAmount){
                    this.promotionTip = '还差 ￥' + Math.ceil(c.minAmount - this.costAll) + ' 可用这张券，凑够再使用';
                    return;
                }
                this.promotionCode = c.code;
                this.handleCheckCode();
            },
            // 凑单推荐：加入购物车（与购物车同店，不会跨店）
            handleAddonAdd(p){
                this.$store.commit('addCart', p.id);
            },
            // 清空购物车
            handleClearCart(){
                this.$store.commit('emptyCart');
                this.showClearConfirm = false;
                this.handleCancelCoupon();
                this.orderTip = '';
                this.stockTip = '';
            },
            //进入确认订单页：收货地址、支付方式与最终金额在确认订单页选择与核对
            handleOrder(){
                if(this.submitting) return;
                if(this.hasStockIssue){
                    this.orderTip = '部分商品库存不足，请调整数量后再结算';
                    return;
                }
                if(!this.validCartList.length){
                    this.orderTip = '购物车里没有可结算的商品';
                    return;
                }
                const query = {};
                if(this.appliedCode) query.coupon = this.appliedCode;
                this.$router.push({ path: '/checkout', query: query });
            },
            // 验证优惠码：由服务端判断是否存在、是否本店可用、是否满门槛、该账号是否已用过
            handleCheckCode(){
                const code = this.promotionCode.trim();
                if(!code){
                    // 清空输入框再点验证：不能残留上一次的优惠
                    this.promotion = 0;
                    this.appliedCode = '';
                    this.promotionTip = '请输入优惠码';
                    return;
                }

                api('/api/coupon/check', {
                    method: 'POST',
                    body: JSON.stringify({
                        code: code,
                        total: this.costAll,
                        seller: this.cartSeller || ''
                    })
                }).then(result => {
                      if(handleUnauthorized(result)) return;
                      if(!result.ok){
                          // 校验失败：清掉之前可能已生效的优惠，避免残留
                          this.promotion = 0;
                          this.appliedCode = '';
                          this.promotionTip = result.data.message || '优惠码无效';
                          return;
                      }
                      const data = result.data;
                      this.promotion = data.amount;
                      this.appliedCode = data.code;
                      this.promotionCode = data.code;
                      this.promotionTip = '已抵扣 ￥' + data.amount;
                  })
                  .catch(() => {
                      this.promotion = 0;
                      this.appliedCode = '';
                      this.promotionTip = '网络异常，请确认后端服务已启动';
                  });
            },
            // 取消使用优惠券
            handleCancelCoupon(){
                this.promotion = 0;
                this.appliedCode = '';
                this.promotionCode = '';
                this.promotionTip = '';
            },
            //修改购物车数量（最少 1，最多不超过库存）
            handleCount(id, count){
                const item = this.cartList.find(it => it.id === id);
                if(!item) return;
                if(count < 0 && item.count === 1) return;
                this.$store.commit('editCartCount', {
                    id: id,
                    count: count
                });
            },
            //删除购物车商品
            handleDelete(id){
                this.$store.commit('deleteCart', id);
            }
        }
    }
</script>

<style scoped>
    .cart-page{
        max-width: 1240px;
        margin: 0 auto;
        padding: 24px 20px 56px;
    }
    /* 下一步确认订单提示卡 */
    .cart-next-card{
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 16px 20px;
        margin-top: 16px;
        background: linear-gradient(120deg, #f5faff 0%, #ffffff 100%);
        border: 1px solid #d9ebff;
        border-radius: 14px;
        flex-wrap: wrap;
    }
    .cart-next-icon{
        flex: none;
        width: 38px;
        height: 38px;
        line-height: 38px;
        text-align: center;
        font-size: 18px;
        background: #e8f3ff;
        border-radius: 50%;
    }
    .cart-next-text{ flex: 1; min-width: 180px; }
    .cart-next-text b{
        display: block;
        font-size: 14px;
        color: #1f2a37;
    }
    .cart-next-text span{
        display: block;
        margin-top: 4px;
        font-size: 12.5px;
        line-height: 1.6;
        color: #8b96a3;
    }
    .cart-next-btn{
        flex: none;
        height: 36px;
        padding: 0 18px;
        font-family: inherit;
        font-size: 13px;
        font-weight: 600;
        color: #2d8cf0;
        background: #fff;
        border: 1px solid #bcdcff;
        border-radius: 999px;
        cursor: pointer;
        transition: all .18s;
    }
    .cart-next-btn:hover{
        color: #fff;
        background: #2d8cf0;
        border-color: #2d8cf0;
    }
    .cart-free-note{
        margin-left: 4px;
        font-size: 11px;
        color: #9aa5b1;
    }
    /* 顶部标题栏 */
    .cart-top{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px 20px;
        flex-wrap: wrap;
        margin-bottom: 18px;
    }
    .cart-top-left{
        display: flex;
        align-items: baseline;
        gap: 12px;
    }
    .cart-top-left h1{
        font-size: 24px;
        font-weight: 700;
        color: #1f2a37;
        letter-spacing: .3px;
    }
    .cart-top-count{
        font-size: 13px;
        color: #8b96a3;
    }
    .cart-top-right{
        display: flex;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
    }
    .cart-live{
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        font-size: 12px;
        color: #5c6b77;
        background: #f0f7ff;
        border: 1px solid #d9ebff;
        border-radius: 999px;
    }
    .cart-live-dot{
        width: 6px;
        height: 6px;
        background: #2d8cf0;
        border-radius: 50%;
        box-shadow: 0 0 0 3px rgba(45,140,240,.15);
    }
    .cart-top-link{
        font-size: 13px;
        color: #2d8cf0;
        font-weight: 500;
    }
    .cart-top-link:hover{
        text-decoration: underline;
    }

    /* 空购物车 */
    .cart-empty-state{
        padding: 64px 24px 72px;
        text-align: center;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
    }
    .cart-empty-icon{
        width: 78px;
        height: 78px;
        margin: 0 auto 18px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #9fc6f5;
        background: #f2f8ff;
        border-radius: 50%;
    }
    .cart-empty-icon svg{
        width: 38px;
        height: 38px;
    }
    .cart-empty-state h2{
        font-size: 18px;
        font-weight: 600;
        color: #2b3845;
        margin-bottom: 8px;
    }
    .cart-empty-state p{
        font-size: 13.5px;
        color: #8b96a3;
        line-height: 1.7;
    }
    .cart-empty-actions{
        display: flex;
        justify-content: center;
        gap: 12px;
        margin-top: 22px;
    }
    .cart-empty-btn{
        padding: 9px 26px;
        font-size: 13.5px;
        font-weight: 600;
        color: #2d8cf0;
        background: #eff6ff;
        border: 1px solid #d6e8fd;
        border-radius: 999px;
        transition: all .18s;
    }
    .cart-empty-btn:hover{
        background: #e2f0ff;
    }
    .cart-empty-btn.primary{
        color: #fff;
        background: linear-gradient(135deg, #4aa3f8, #2d8cf0);
        border-color: transparent;
        box-shadow: 0 6px 16px rgba(45,140,240,.25);
    }
    .cart-empty-btn.primary:hover{
        filter: brightness(1.04);
    }

    /* 布局：左商品，右订单摘要 */
    .cart-layout{
        display: grid;
        grid-template-columns: minmax(0, 1fr) 332px;
        gap: 20px;
        align-items: start;
    }
    .cart-main{
        min-width: 0;
    }
    .cart-card{
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
        margin-bottom: 14px;
    }

    /* 店铺条 */
    .cart-shop{
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        padding: 12px 18px;
        margin-bottom: 14px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
    }
    .cart-shop-tag{
        padding: 2px 8px;
        font-size: 11.5px;
        font-weight: 600;
        color: #2d8cf0;
        background: rgba(45,140,240,.08);
        border-radius: 5px;
    }
    .cart-shop-name{
        font-size: 14px;
        font-weight: 600;
        color: #1f2a37;
    }
    .cart-shop-note{
        font-size: 12px;
        color: #9aa5b1;
    }
    .cart-shop-clear{
        margin-left: auto;
        font-size: 12.5px;
        color: #8b96a3;
        cursor: pointer;
        transition: color .16s;
    }
    .cart-shop-clear:hover{
        color: #f2352e;
    }

    /* 商品清单 */
    .cart-list{
        overflow: hidden;
    }
    .cart-list-head,
    .cart-row{
        display: grid;
        grid-template-columns: minmax(0, 1fr) 96px 132px 100px 56px;
        align-items: center;
        column-gap: 8px;
    }
    .cart-list-head{
        padding: 11px 18px;
        font-size: 12.5px;
        color: #8b96a3;
        background: #f8fafc;
        border-bottom: 1px solid #edf0f5;
    }
    .ta-c{
        text-align: center;
    }
    .cart-row{
        padding: 16px 18px;
        border-bottom: 1px solid #f1f4f8;
        transition: background .16s;
    }
    .cart-row:last-child{
        border-bottom: none;
    }
    .cart-row:hover{
        background: #fcfdff;
    }
    .cart-info{
        display: flex;
        align-items: center;
        gap: 14px;
        min-width: 0;
    }
    .cart-thumb{
        flex: none;
        width: 72px;
        height: 72px;
        padding: 4px;
        box-sizing: border-box;
        background: #fafbfc;
        border: 1px solid #eef1f5;
        border-radius: 10px;
        transition: border-color .18s;
    }
    .cart-thumb:hover{
        border-color: #cfe4fb;
    }
    .cart-thumb img{
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
    }
    .cart-meta{
        min-width: 0;
    }
    .cart-name{
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        font-size: 14px;
        font-weight: 600;
        line-height: 1.45;
        color: #1f2a37;
        transition: color .16s;
    }
    .cart-name:hover{
        color: #2d8cf0;
    }
    .cart-tags{
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 5px;
    }
    .cart-tags span{
        padding: 1px 7px;
        font-size: 11px;
        color: #7a8794;
        background: #f5f7fa;
        border-radius: 4px;
    }
    .cart-stock{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 6px;
        font-size: 12px;
        color: #8b96a3;
    }
    .cart-stock em{
        padding: 1px 6px;
        font-style: normal;
        font-size: 11px;
        border-radius: 4px;
    }
    .cart-stock.low{
        color: #d97706;
    }
    .cart-stock.low em,
    .cart-stock.warn em{
        color: #c2410c;
        background: #fff3e6;
    }
    .cart-stock.warn{
        color: #d92d20;
    }
    .cart-price{
        text-align: center;
        font-size: 13.5px;
        color: #5c6b77;
    }
    .cart-count{
        display: flex;
        justify-content: center;
    }
    .cart-stepper{
        display: inline-flex;
        align-items: center;
        border: 1px solid #e2e7ee;
        border-radius: 8px;
        overflow: hidden;
        background: #fff;
    }
    .cart-stepper button{
        width: 30px;
        height: 30px;
        padding: 0;
        font-size: 16px;
        font-family: inherit;
        line-height: 1;
        color: #3c4854;
        background: #f7f9fc;
        border: none;
        cursor: pointer;
        transition: background .15s, color .15s;
    }
    .cart-stepper button:hover{
        color: #2d8cf0;
        background: #eef6ff;
    }
    .cart-stepper button.disabled{
        color: #c3ccd6;
        background: #f7f9fc;
        cursor: not-allowed;
    }
    .cart-stepper span{
        min-width: 38px;
        text-align: center;
        font-size: 13.5px;
        font-weight: 600;
        color: #1f2a37;
    }
    .cart-cost{
        text-align: center;
        font-size: 15px;
        font-weight: 700;
        color: #e4393c;
    }
    .cart-delete{
        text-align: center;
    }
    .cart-del-btn{
        font-size: 12.5px;
        color: #8b96a3;
        cursor: pointer;
        transition: color .16s;
    }
    .cart-del-btn:hover{
        color: #f2352e;
    }
    .cart-stock-tip{
        margin: -4px 0 14px;
        padding: 9px 14px;
        font-size: 12.5px;
        color: #b45309;
        background: #fffbeb;
        border: 1px solid #fde68a;
        border-radius: 8px;
    }

    /* 已售罄商品 */
    .cart-soldout{
        padding: 14px 18px;
        background: #fafbfc;
    }
    .cart-soldout-head{
        margin-bottom: 8px;
        font-size: 12.5px;
        color: #9aa5b1;
    }
    .cart-soldout-row{
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 8px 0;
    }
    .cart-soldout-row img{
        width: 48px;
        height: 48px;
        object-fit: contain;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 8px;
        opacity: .55;
    }
    .cart-soldout-meta{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
    }
    .cart-soldout-meta b{
        font-size: 13px;
        font-weight: 500;
        color: #7a8794;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .cart-soldout-meta span{
        font-size: 11.5px;
        color: #b0b9c3;
    }

    /* 凑单 */
    .cart-addon{
        padding: 16px 18px;
        background: #fffaf5;
        border-color: #ffe6d1;
    }
    .cart-addon-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 18px;
        flex-wrap: wrap;
        margin-bottom: 12px;
    }
    .cart-addon-copy{
        min-width: 0;
    }
    .cart-addon-copy b{
        display: block;
        font-size: 14px;
        font-weight: 600;
        color: #c34a07;
    }
    .cart-addon-copy b em{
        margin: 0 2px;
        font-size: 17px;
        font-style: normal;
        font-weight: 800;
        color: #f2550e;
    }
    .cart-addon-copy small{
        display: block;
        margin-top: 4px;
        font-size: 12px;
        color: #9a7b64;
    }
    .cart-addon-copy small a{
        color: #2d8cf0;
    }
    .cart-addon-copy small a:hover{
        text-decoration: underline;
    }
    .cart-addon-progress{
        flex: none;
        width: 200px;
        max-width: 100%;
    }
    .cart-addon-progress span{
        display: block;
        margin-bottom: 5px;
        font-size: 11.5px;
        color: #a58369;
        text-align: right;
    }
    .cart-addon-bar{
        height: 6px;
        overflow: hidden;
        background: #ffe6d1;
        border-radius: 3px;
    }
    .cart-addon-bar i{
        display: block;
        height: 100%;
        background: linear-gradient(90deg, #ffb347, #ff6a1a);
        border-radius: 3px;
        transition: width .25s;
    }
    .cart-addon-list{
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
    }
    .cart-addon-item{
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        padding: 9px 10px;
        background: #fff;
        border: 1px solid #ffead9;
        border-radius: 10px;
    }
    .cart-addon-thumb{
        flex: none;
        width: 46px;
        height: 46px;
        padding: 4px;
        box-sizing: border-box;
        background: #fafbfc;
        border: 1px solid #f0f3f7;
        border-radius: 8px;
    }
    .cart-addon-thumb img{
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
    }
    .cart-addon-info{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .cart-addon-info b{
        font-size: 12.5px;
        font-weight: 500;
        color: #2b3845;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .cart-addon-info > span{
        font-size: 12px;
        font-weight: 700;
        color: #e4393c;
    }
    .cart-addon-info > span em{
        margin-left: 4px;
        padding: 1px 5px;
        font-style: normal;
        font-weight: 500;
        font-size: 11px;
        color: #c34a07;
        background: #fff2e6;
        border-radius: 4px;
    }
    .cart-addon-stock{
        font-size: 11px;
        color: #b09279;
    }
    .cart-addon-btn{
        flex: none;
        padding: 5px 10px;
        font-size: 12px;
        font-family: inherit;
        color: #fff;
        background: #ff7a1a;
        border: none;
        border-radius: 6px;
        cursor: pointer;
        transition: background .16s;
    }
    .cart-addon-btn:hover{
        background: #f2550e;
    }
    .cart-addon-empty{
        padding: 8px 0 2px;
        font-size: 12.5px;
        color: #a58369;
        text-align: center;
    }

    /* 优惠券卡片 */
    .cart-coupon-card{
        padding: 16px 18px;
    }
    .cart-card-title{
        font-size: 14px;
        font-weight: 600;
        color: #1f2a37;
    }
    .cart-coupon-card > .cart-card-title{
        margin-bottom: 12px;
    }
    .cart-coupon-banner{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
        padding: 11px 14px;
        background: #fff8f2;
        border: 1px solid #ffe2c9;
        border-radius: 10px;
        flex-wrap: wrap;
    }
    .cart-coupon-banner-text{
        font-size: 13px;
        font-weight: 600;
        color: #c34a07;
    }
    .cart-coupon-banner-btn{
        flex: none;
        padding: 6px 18px;
        font-size: 12.5px;
        font-weight: 600;
        font-family: inherit;
        color: #fff;
        background: linear-gradient(135deg, #ff8a3d, #f2550e);
        border: none;
        border-radius: 999px;
        cursor: pointer;
        transition: transform .15s, box-shadow .15s;
    }
    .cart-coupon-banner-btn:hover{
        transform: translateY(-1px);
        box-shadow: 0 6px 14px rgba(255, 106, 26, .25);
    }
    .cart-coupon-banner-ok{
        flex: none;
        font-size: 12.5px;
        font-weight: 600;
        color: #0f8a4d;
    }
    .cart-my-coupons{
        display: flex;
        align-items: flex-start;
        gap: 12px;
        margin-bottom: 14px;
    }
    .cart-my-label{
        flex: none;
        padding-top: 7px;
        font-size: 12.5px;
        color: #8b96a3;
    }
    .cart-my-list{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
    }
    .cart-my-empty-text{
        font-size: 12.5px;
        color: #9aa5b1;
    }
    .cart-coupon-chip{
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        font-family: inherit;
        font-size: 12px;
        color: #d94e08;
        background: #fff8f2;
        border: 1px dashed #ffc89c;
        border-radius: 8px;
        cursor: pointer;
        transition: border-color .16s, background .16s, box-shadow .16s;
    }
    .cart-coupon-chip b{
        font-size: 15px;
        font-weight: 700;
    }
    .cart-coupon-chip em{
        padding-left: 6px;
        font-style: normal;
        font-size: 11.5px;
        color: #b06a3a;
        border-left: 1px solid #ffd9b8;
    }
    .cart-coupon-chip:hover{
        background: #fff2e8;
        border-color: #ff8a3d;
    }
    .cart-coupon-chip.disabled{
        color: #9aa5b1;
        background: #f7f8fa;
        border-color: #e2e7ee;
        cursor: not-allowed;
    }
    .cart-coupon-chip.disabled b{
        color: #8b96a3;
    }
    .cart-coupon-chip.disabled em{
        color: #9aa5b1;
        border-left-color: #e2e7ee;
    }
    .cart-coupon-chip.on{
        color: #fff;
        background: linear-gradient(135deg, #ff8a3d, #f2550e);
        border: 1px solid #f2550e;
        box-shadow: 0 4px 10px rgba(255, 106, 26, .22);
    }
    .cart-coupon-chip.on em{
        color: #fff;
        border-left-color: rgba(255, 255, 255, .45);
    }
    .cart-my-more{
        font-size: 12.5px;
        color: #2d8cf0;
    }
    .cart-my-more:hover{
        text-decoration: underline;
    }
    .cart-promotion{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        padding-top: 14px;
        border-top: 1px dashed #eef1f5;
    }
    .cart-promotion-label{
        font-size: 12.5px;
        color: #8b96a3;
    }
    .cart-promotion input{
        width: 190px;
        padding: 7px 10px;
        font-size: 13px;
        font-family: inherit;
        color: #222;
        background: #fff;
        border: 1px solid #dddee1;
        border-radius: 6px;
        outline: none;
        transition: border-color .2s, box-shadow .2s;
    }
    .cart-promotion input:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.12);
    }
    .cart-promotion input:disabled{
        color: #8b96a3;
        background: #f5f7fa;
        cursor: not-allowed;
    }
    .cart-control-promotion{
        padding: 7px 16px;
        font-size: 12.5px;
        font-family: inherit;
        color: #fff;
        background: #2d8cf0;
        border: none;
        border-radius: 6px;
        cursor: pointer;
        transition: background .16s;
    }
    .cart-control-promotion:hover{
        background: #1f7ce0;
    }
    .cart-control-cancel{
        padding: 0 4px;
        font-size: 12.5px;
        font-family: inherit;
        color: #8b96a3;
        background: none;
        border: none;
        cursor: pointer;
        text-decoration: underline;
    }
    .cart-control-cancel:hover{
        color: #f2352e;
    }
    .cart-promotion-tip{
        width: 100%;
        font-size: 12.5px;
        color: #f2352e;
    }
    .cart-promotion-tip.ok{
        color: #0f8a4d;
    }

    /* 收货地址 */
    .cart-address{
        padding: 16px 18px 18px;
    }
    .cart-address-head{
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 12px;
    }
    .cart-address-required{
        padding: 0 6px;
        height: 18px;
        line-height: 18px;
        font-size: 11.5px;
        color: #f2352e;
        background: rgba(242,53,46,.08);
        border-radius: 3px;
    }
    .cart-address-row{
        display: flex;
        gap: 12px;
        margin-bottom: 10px;
    }
    .cart-address-field{
        flex: 1;
        min-width: 0;
    }
    .cart-address-input{
        display: block;
        width: 100%;
        box-sizing: border-box;
        padding: 10px 12px;
        font-family: inherit;
        font-size: 13.5px;
        line-height: 1.6;
        color: #222;
        background: #fff;
        border: 1px solid #dddee1;
        border-radius: 8px;
        outline: none;
        resize: vertical;
        transition: border-color .2s, box-shadow .2s;
    }
    .cart-address-input::placeholder{
        color: #b4bdc7;
    }
    .cart-address-input:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.12);
    }
    .cart-address-input.invalid{
        border-color: #f2352e;
        box-shadow: 0 0 0 3px rgba(242,53,46,.1);
    }
    .cart-address-error{
        margin-top: 6px;
        font-size: 12px;
        color: #f2352e;
    }

    /* 右侧订单摘要 */
    .cart-side{
        position: sticky;
        top: 82px;
    }
    .cart-summary{
        padding: 20px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
        box-shadow: 0 8px 24px rgba(31, 42, 55, .04);
    }
    .cart-summary-title{
        margin-bottom: 12px;
        font-size: 16px;
        font-weight: 700;
        color: #1f2a37;
    }
    .cart-summary-row{
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 6px 0;
        font-size: 13.5px;
        color: #7a8794;
    }
    .cart-summary-row b{
        font-weight: 600;
        color: #2b3845;
    }
    .cart-summary-row b.free{
        color: #0f8a4d;
    }
    .cart-summary-row.discount b{
        color: #f2550e;
    }
    .cart-summary-divider{
        margin: 10px 0;
        border-top: 1px dashed #e5eaf0;
    }
    .cart-summary-total{
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin-bottom: 16px;
    }
    .cart-summary-total span{
        font-size: 14px;
        color: #3c4854;
        font-weight: 600;
    }
    .cart-summary-total b{
        font-size: 28px;
        font-weight: 800;
        line-height: 1;
        color: #e4393c;
        letter-spacing: -.5px;
    }
    .cart-summary-total b i{
        margin-right: 2px;
        font-size: 15px;
        font-style: normal;
        font-weight: 600;
    }
    .cart-order-btn{
        height: 46px;
        line-height: 46px;
        text-align: center;
        font-size: 15px;
        font-weight: 600;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45, #e4393c);
        border-radius: 10px;
        cursor: pointer;
        user-select: none;
        box-shadow: 0 8px 18px rgba(228, 57, 60, .24);
        transition: transform .15s, box-shadow .15s, filter .15s;
    }
    .cart-order-btn:hover{
        transform: translateY(-1px);
        filter: brightness(1.03);
        box-shadow: 0 10px 22px rgba(228, 57, 60, .3);
    }
    .cart-order-btn.disabled{
        background: #c9d3df;
        box-shadow: none;
        cursor: not-allowed;
        transform: none;
        filter: none;
    }
    .cart-order-hint{
        margin-top: 8px;
        text-align: center;
        font-size: 12px;
        color: #9aa5b1;
    }
    .cart-order-tip{
        margin-top: 8px;
        padding: 8px 10px;
        font-size: 12.5px;
        line-height: 1.5;
        color: #d92d20;
        background: #fef3f2;
        border: 1px solid #fde2df;
        border-radius: 8px;
    }
    .cart-summary-safe{
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 4px 12px;
        margin-top: 14px;
        padding-top: 12px;
        border-top: 1px dashed #e5eaf0;
        font-size: 11.5px;
        color: #9aa5b1;
    }

    /* 清空确认弹窗 */
    .cart-mask{
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 120;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        background: rgba(17, 24, 39, .45);
    }
    .cart-dialog{
        width: 360px;
        max-width: 100%;
        background: #fff;
        border-radius: 14px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, .2);
        overflow: hidden;
    }
    .cart-dialog-title{
        padding: 16px 20px;
        font-size: 15px;
        font-weight: 600;
        color: #1f2a37;
        border-bottom: 1px solid #eef1f5;
    }
    .cart-dialog-body{
        padding: 18px 20px;
        font-size: 13.5px;
        line-height: 1.7;
        color: #5c6b77;
    }
    .cart-dialog-foot{
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        padding: 0 20px 18px;
    }
    .cart-dialog-btn{
        padding: 8px 18px;
        font-size: 13px;
        font-family: inherit;
        color: #5c6b77;
        background: #f5f7fa;
        border: 1px solid #e2e7ed;
        border-radius: 8px;
        cursor: pointer;
    }
    .cart-dialog-btn:hover{
        background: #eef1f5;
    }
    .cart-dialog-btn.danger{
        color: #fff;
        background: #e4393c;
        border-color: #e4393c;
    }
    .cart-dialog-btn.danger:hover{
        background: #cf2f32;
    }

    @media (max-width: 960px){
        .cart-layout{
            grid-template-columns: minmax(0, 1fr) 290px;
        }
    }
    @media (max-width: 820px){
        .cart-page{
            padding: 14px 12px 36px;
        }
        .cart-top{
            margin-bottom: 12px;
        }
        .cart-top-left h1{
            font-size: 20px;
        }
        .cart-live{
            font-size: 11px;
        }
        .cart-layout{
            grid-template-columns: minmax(0, 1fr);
            gap: 14px;
        }
        .cart-side{
            position: static;
        }
        .cart-list-head{
            display: none;
        }
        .cart-row{
            grid-template-columns: minmax(0, 1fr) auto;
            grid-template-areas:
                "info info"
                "price count"
                "cost delete";
            row-gap: 10px;
            padding: 14px;
        }
        .cart-row .cart-info{
            grid-area: info;
        }
        .cart-row .cart-price{
            grid-area: price;
            text-align: left;
            font-size: 12px;
        }
        .cart-row .cart-price::before{
            content: "单价 ";
            color: #a8b2bd;
        }
        .cart-row .cart-count{
            grid-area: count;
            justify-content: flex-end;
        }
        .cart-row .cart-cost{
            grid-area: cost;
            text-align: left;
        }
        .cart-row .cart-delete{
            grid-area: delete;
            text-align: right;
        }
        .cart-thumb{
            width: 64px;
            height: 64px;
        }
        .cart-addon-list{
            grid-template-columns: 1fr;
        }
        .cart-addon-progress{
            width: 100%;
        }
        .cart-addon-progress span{
            text-align: left;
        }
        .cart-coupon-card,
        .cart-address,
        .cart-addon{
            padding: 14px;
        }
        .cart-my-coupons{
            flex-direction: column;
            gap: 6px;
        }
        .cart-my-label{
            padding-top: 0;
        }
        .cart-address-row{
            flex-direction: column;
            gap: 10px;
        }
        .cart-shop{
            padding: 10px 14px;
            gap: 8px;
        }
        .cart-shop-note{
            display: none;
        }
        .cart-summary{
            padding: 16px;
        }
        .cart-promotion input{
            flex: 1;
            min-width: 0;
            width: auto;
        }
    }
</style>
