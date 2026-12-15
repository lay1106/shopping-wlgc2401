<template>
    <div class="orders">
        <div class="orders-header">
            <div class="orders-header-title">我的订单</div>
            <div class="orders-header-desc" v-if="orders.length">共 {{ orders.length }} 笔订单</div>
        </div>

        <div class="orders-tip" v-if="pageTip">{{ pageTip }}</div>

        <div class="orders-empty" v-if="!loading && !orders.length">
            <p>还没有订单</p>
            <router-link to="/list" class="orders-empty-link">去挑点好东西</router-link>
        </div>

        <div class="orders-loading" v-if="loading">加载中…</div>

        <div class="order-card" v-for="order in orders" :key="order.id">
            <!-- 订单头 -->
            <div class="order-head">
                <div class="order-head-left">
                    <span class="order-no">订单号 {{ order.orderNo }}</span>
                    <span class="order-time">下单时间 {{ order.createdAt }}</span>
                </div>
                <span class="order-status" :class="'status-' + order.status">
                    {{ statusText(order.status) }}
                </span>
            </div>

            <!-- 运输中：倒计时提示 -->
            <div class="order-ship-tip" v-if="order.status === 'shipping'">
                <span class="order-ship-dot"></span>
                商家已发货，正在运输中，预计 <b>{{ remainText(order) }}</b> 后送达
            </div>

            <!-- 已送达 / 已退货信息 -->
            <div class="order-done-tip" v-if="order.status === 'delivered'">
                订单已于 {{ order.deliverAt }} 送达，如有问题可在下方申请退货
            </div>
            <div class="order-return-tip" v-if="order.status === 'returned'">
                已于 {{ order.returnedAt }} 退货成功，退款 ¥{{ order.payAmount }} 按原支付方式退回
                <template v-if="order.couponCode">
                    <br>
                    <span class="order-coupon-warn">活动优惠券不可返还（本单使用的 {{ order.couponCode }} 已失效）</span>
                </template>
                <template v-else>
                    <br>
                    <span class="order-coupon-note">本单未使用优惠券</span>
                </template>
                <div class="order-return-reason" v-if="order.returnReason">
                    退货原因：{{ order.returnReason }}
                </div>
            </div>

            <!-- 商品明细 -->
            <div class="order-items">
                <div class="order-item" v-for="(item, index) in order.items" :key="index">
                    <img :src="item.image" :alt="item.name">
                    <div class="order-item-name">{{ item.name }}</div>
                    <div class="order-item-price">￥ {{ item.cost }}</div>
                    <div class="order-item-count">× {{ item.count }}</div>
                    <div class="order-item-cost">￥ {{ item.cost * item.count }}</div>
                </div>
            </div>

            <!-- 收货与金额 -->
            <div class="order-foot">
                <div class="order-address">
                    <span class="order-address-label">收货信息</span>
                    <span class="order-receiver">{{ order.recipient || '—' }}</span>
                    <span class="order-receiver-phone" v-if="order.phone">{{ order.phone }}</span>
                    <div class="order-address-text">{{ order.address }}</div>
                </div>
                <div class="order-sum">
                    <span>商品总额 ¥{{ order.goodsAmount }}</span>
                    <span v-if="order.discount">
                        优惠 -¥{{ order.discount }}（{{ order.couponCode }}）
                    </span>
                    <span class="order-pay">实付 ¥{{ order.payAmount }}</span>
                </div>
            </div>

            <!-- 操作 -->
            <div class="order-actions" v-if="order.status !== 'returned'">
                <span class="order-return-btn" @click="openReturn(order)">申请退货</span>
                <span class="order-return-hint">退货后活动优惠券不可返还</span>
            </div>
            <div class="order-actions" v-else>
                <span class="order-return-disabled">该订单已退货</span>
            </div>
        </div>

        <!-- 退货确认弹窗 -->
        <div class="order-mask" v-if="returnTarget" @click.self="closeReturn">
            <div class="order-dialog">
                <div class="order-dialog-title">申请退货</div>
                <div class="order-dialog-body">
                    <p class="order-dialog-line">
                        订单号：{{ returnTarget.orderNo }}<br>
                        退款金额：<b>¥{{ returnTarget.payAmount }}</b>
                    </p>
                    <p class="order-dialog-warn" v-if="returnTarget.couponCode">
                        注意：本单使用了活动优惠券 {{ returnTarget.couponCode }}（优惠 ¥{{ returnTarget.discount }}），
                        <b>活动优惠券不可返还</b>，退货后该券不会退回账户。
                    </p>
                    <p class="order-dialog-warn" v-else>
                        本单未使用优惠券，退款金额为实付金额。
                    </p>
                    <div class="order-dialog-field">
                        <div class="order-dialog-label">
                            退货原因
                            <span class="order-dialog-required">必填</span>
                        </div>
                        <select class="order-dialog-input order-dialog-select"
                                :class="{ invalid: returnReasonError }"
                                v-model="returnReason"
                                @change="returnReasonError = ''">
                            <option value="" disabled>请选择退货原因</option>
                            <option v-for="r in returnReasons" :key="r" :value="r">{{ r }}</option>
                        </select>
                        <div class="order-dialog-error" v-if="returnReasonError">{{ returnReasonError }}</div>
                    </div>
                    <div class="order-dialog-field" v-if="returnReason === '其他原因'">
                        <textarea class="order-dialog-input"
                                  rows="2"
                                  v-model="returnReasonDetail"
                                  placeholder="请填写具体退货原因"
                                  @input="returnReasonError = ''"></textarea>
                    </div>
                </div>
                <div class="order-dialog-foot">
                    <span class="order-dialog-btn ghost" @click="closeReturn">再想想</span>
                    <span class="order-dialog-btn primary"
                          :class="{ disabled: returning }"
                          @click="submitReturn">{{ returning ? '处理中…' : '确认退货' }}</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
    export default {
        name: "orders",
        data(){
            return {
                orders: [],
                loading: true,
                // 本地秒表：用来把服务端返回的剩余秒数往下减
                tick: 0,
                timer: null,
                refreshing: false,
                pageTip: '',
                // 退货弹窗
                returnTarget: null,
                returnReasons: [
                    '商品与描述不符',
                    '商品存在质量问题',
                    '尺寸 / 型号不合适',
                    '不想要了 / 拍错了',
                    '其他原因'
                ],
                returnReason: '',
                returnReasonDetail: '',
                returnReasonError: '',
                returning: false
            }
        },
        computed: {
            username(){
                return this.$store.state.username || '';
            },
            hasShipping(){
                return this.orders.some(o => o.status === 'shipping');
            }
        },
        created(){
            this.fetchOrders();
            // 每秒走一格：倒计时到 0 时自动去服务端拉最新状态（自动变「已送达」）
            this.timer = setInterval(() => {
                if(!this.hasShipping) return;
                this.tick++;
                const allArrived = this.orders
                    .filter(o => o.status === 'shipping')
                    .every(o => this.remainOf(o) <= 0);
                if(allArrived && !this.refreshing){
                    this.fetchOrders();
                }
            }, 1000);
        },
        beforeDestroy(){
            if(this.timer){
                clearInterval(this.timer);
                this.timer = null;
            }
        },
        methods: {
            fetchOrders(){
                if(!this.username){
                    this.loading = false;
                    return;
                }
                this.refreshing = true;
                fetch('/api/orders?username=' + encodeURIComponent(this.username))
                    .then(res => res.json().then(data => ({ ok: res.ok, data })))
                    .then(({ ok, data }) => {
                        this.loading = false;
                        this.refreshing = false;
                        if(!ok){
                            this.pageTip = data.message || '订单加载失败';
                            return;
                        }
                        this.orders = data.orders || [];
                        // 重新拿到最新剩余秒数，本地秒表归零
                        this.tick = 0;
                    })
                    .catch(() => {
                        this.loading = false;
                        this.refreshing = false;
                        this.pageTip = '网络异常，请确认后端服务已启动';
                    });
            },
            // 剩余送达秒数（服务端给的基数 - 本地已走过的秒数）
            remainOf(order){
                return Math.max(0, (order.remainSeconds || 0) - this.tick);
            },
            remainText(order){
                const total = this.remainOf(order);
                const m = Math.floor(total / 60);
                const s = total % 60;
                return m + ' 分 ' + String(s).padStart(2, '0') + ' 秒';
            },
            statusText(status){
                if(status === 'shipping') return '运输中';
                if(status === 'delivered') return '已送达';
                if(status === 'returned') return '已退货';
                return status;
            },
            openReturn(order){
                this.returnTarget = order;
                this.returnReason = '';
                this.returnReasonDetail = '';
                this.returnReasonError = '';
                this.pageTip = '';
            },
            closeReturn(){
                if(this.returning) return;
                this.returnTarget = null;
                this.returnReason = '';
                this.returnReasonDetail = '';
                this.returnReasonError = '';
            },
            submitReturn(){
                if(!this.returnTarget || this.returning) return;

                // 退货原因必填：先选原因，选「其他原因」时还要填具体说明
                this.returnReasonError = '';
                if(!this.returnReason){
                    this.returnReasonError = '请选择退货原因';
                    return;
                }
                let reason = this.returnReason;
                if(this.returnReason === '其他原因'){
                    const detail = this.returnReasonDetail.trim();
                    if(!detail){
                        this.returnReasonError = '请填写具体退货原因';
                        return;
                    }
                    reason = '其他：' + detail;
                }

                this.returning = true;
                fetch('/api/orders/' + this.returnTarget.id + '/return', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: this.username,
                        reason: reason
                    })
                }).then(res => res.json().then(data => ({ ok: res.ok, data })))
                  .then(({ ok, data }) => {
                      this.returning = false;
                      if(!ok){
                          this.pageTip = data.message || '退货失败';
                          return;
                      }
                      this.returnTarget = null;
                      this.returnReason = '';
                      this.returnReasonDetail = '';
                      // 退货成功：把弹窗提示带到页面上（含「活动优惠券不可返还」）
                      this.pageTip = data.message
                          + (data.couponTip ? '；' + data.couponTip : '');
                      this.fetchOrders();
                  })
                  .catch(() => {
                      this.returning = false;
                      this.pageTip = '网络异常，请稍后重试';
                  });
            }
        }
    }
</script>

<style scoped>
    .orders{
        margin: 32px;
        background: #fff;
        border: 1px solid #dddee1;
        border-radius: 10px;
        overflow: hidden;
    }
    .orders-header{
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 16px 32px;
        border-bottom: 1px solid #dddee1;
        background: #f8f8f9;
    }
    .orders-header-title{
        font-size: 16px;
        color: #222;
    }
    .orders-header-desc{
        font-size: 13px;
        color: #8b96a3;
    }
    .orders-tip{
        margin: 16px 32px 0;
        padding: 10px 14px;
        font-size: 13px;
        line-height: 1.6;
        color: #8a5a00;
        background: #fff8e6;
        border: 1px solid #ffe2a8;
        border-radius: 6px;
    }
    .orders-empty,
    .orders-loading{
        padding: 64px 32px;
        text-align: center;
        color: #8b96a3;
    }
    .orders-empty p{
        margin: 0 0 12px;
    }
    .orders-empty-link{
        display: inline-block;
        padding: 8px 24px;
        font-size: 14px;
        color: #fff;
        background: #2d8cf0;
        border-radius: 6px;
    }
    /* 订单卡片 */
    .order-card{
        border-bottom: 10px solid #f4f6f9;
    }
    .order-card:last-of-type{
        border-bottom: none;
    }
    .order-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 14px 32px;
        background: #fcfdfe;
        border-bottom: 1px solid #eef1f5;
    }
    .order-head-left{
        display: flex;
        align-items: center;
    }
    .order-no{
        font-size: 13px;
        color: #222;
        font-family: Consolas, Monaco, monospace;
    }
    .order-time{
        margin-left: 16px;
        font-size: 12px;
        color: #9aa5b1;
    }
    .order-status{
        padding: 3px 12px;
        font-size: 12px;
        border-radius: 20px;
    }
    .status-shipping{
        color: #b26a00;
        background: #fff4e0;
        border: 1px solid #ffddad;
    }
    .status-delivered{
        color: #0f8a4d;
        background: #eaf7f0;
        border: 1px solid #bfe6d2;
    }
    .status-returned{
        color: #77828f;
        background: #f1f3f6;
        border: 1px solid #dde2e8;
    }
    /* 状态提示条 */
    .order-ship-tip{
        margin: 14px 32px 0;
        padding: 10px 14px;
        font-size: 13px;
        color: #8a5a00;
        background: #fffaf0;
        border: 1px solid #ffe6bd;
        border-radius: 6px;
    }
    .order-ship-tip b{
        color: #d97706;
    }
    .order-ship-dot{
        display: inline-block;
        width: 8px;
        height: 8px;
        margin-right: 8px;
        background: #f59e0b;
        border-radius: 50%;
        animation: shipPulse 1.2s infinite ease-in-out;
    }
    @keyframes shipPulse{
        0%   { box-shadow: 0 0 0 0 rgba(245,158,11,.5); }
        70%  { box-shadow: 0 0 0 6px rgba(245,158,11,0); }
        100% { box-shadow: 0 0 0 0 rgba(245,158,11,0); }
    }
    .order-done-tip{
        margin: 14px 32px 0;
        padding: 10px 14px;
        font-size: 13px;
        color: #0f8a4d;
        background: #f2fbf6;
        border: 1px solid #cdeedb;
        border-radius: 6px;
    }
    .order-return-tip{
        margin: 14px 32px 0;
        padding: 10px 14px;
        font-size: 13px;
        line-height: 1.7;
        color: #5c6b77;
        background: #f7f8fa;
        border: 1px solid #e6eaef;
        border-radius: 6px;
    }
    .order-coupon-warn{
        color: #f2352e;
    }
    .order-coupon-note{
        color: #8b96a3;
    }
    /* 商品明细 */
    .order-items{
        padding: 8px 32px;
    }
    .order-item{
        display: flex;
        align-items: center;
        padding: 10px 0;
        border-bottom: 1px dashed #eef1f5;
    }
    .order-item:last-child{
        border-bottom: none;
    }
    .order-item img{
        width: 52px;
        height: 52px;
        object-fit: contain;
        border: 1px solid #eef1f5;
        border-radius: 6px;
        background: #fafbfc;
    }
    .order-item-name{
        flex: 1;
        padding: 0 14px;
        font-size: 14px;
        color: #333;
    }
    .order-item-price,
    .order-item-count{
        width: 90px;
        font-size: 13px;
        color: #8b96a3;
        text-align: center;
    }
    .order-item-cost{
        width: 100px;
        font-size: 14px;
        color: #f2352e;
        text-align: right;
    }
    /* 底部 */
    .order-foot{
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        padding: 12px 32px 4px;
    }
    .order-address{
        flex: 1;
        padding-right: 24px;
        font-size: 13px;
        line-height: 1.7;
        color: #5c6b77;
    }
    .order-address-label{
        margin-right: 8px;
        padding: 1px 6px;
        font-size: 12px;
        color: #2d8cf0;
        background: rgba(45,140,240,.08);
        border-radius: 3px;
    }
    .order-receiver{
        color: #222;
        font-weight: 600;
    }
    .order-receiver-phone{
        margin-left: 10px;
        color: #5c6b77;
    }
    .order-address-text{
        margin-top: 2px;
    }
    .order-sum{
        text-align: right;
        font-size: 13px;
        color: #8b96a3;
        line-height: 1.9;
        white-space: nowrap;
    }
    .order-sum span{
        display: block;
    }
    .order-pay{
        font-size: 15px;
        color: #f2352e;
    }
    .order-actions{
        display: flex;
        align-items: center;
        justify-content: flex-end;
        padding: 8px 32px 18px;
    }
    .order-return-btn{
        padding: 7px 22px;
        font-size: 13px;
        color: #f2352e;
        background: #fff;
        border: 1px solid #f2352e;
        border-radius: 6px;
        cursor: pointer;
        transition: background .2s, color .2s;
    }
    .order-return-btn:hover{
        color: #fff;
        background: #f2352e;
    }
    .order-return-hint{
        margin-right: 12px;
        font-size: 12px;
        color: #b4bdc7;
    }
    .order-return-disabled{
        font-size: 13px;
        color: #b4bdc7;
    }
    /* 退货弹窗 */
    .order-mask{
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 99;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(17, 24, 39, .45);
    }
    .order-dialog{
        width: 420px;
        background: #fff;
        border-radius: 12px;
        box-shadow: 0 20px 50px rgba(0,0,0,.2);
        overflow: hidden;
    }
    .order-dialog-title{
        padding: 18px 24px;
        font-size: 16px;
        color: #222;
        border-bottom: 1px solid #eef1f5;
    }
    .order-dialog-body{
        padding: 18px 24px;
    }
    .order-dialog-line{
        margin: 0 0 12px;
        font-size: 13px;
        line-height: 1.8;
        color: #5c6b77;
    }
    .order-dialog-line b{
        color: #f2352e;
        font-size: 15px;
    }
    .order-dialog-warn{
        margin: 0 0 14px;
        padding: 10px 12px;
        font-size: 12.5px;
        line-height: 1.7;
        color: #b26a00;
        background: #fff8ea;
        border: 1px solid #ffe2a8;
        border-radius: 6px;
    }
    .order-dialog-warn b{
        color: #f2352e;
    }
    .order-dialog-input{
        display: block;
        width: 100%;
        box-sizing: border-box;
        padding: 10px 12px;
        font-family: inherit;
        font-size: 13px;
        color: #222;
        border: 1px solid #dddee1;
        border-radius: 6px;
        outline: none;
        transition: border-color .2s, box-shadow .2s;
    }
    .order-dialog-input:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.12);
    }
    .order-dialog-input.invalid{
        border-color: #f2352e;
        box-shadow: 0 0 0 3px rgba(242,53,46,.1);
    }
    .order-dialog-field{
        margin-bottom: 12px;
    }
    .order-dialog-label{
        margin-bottom: 6px;
        font-size: 13px;
        color: #5c6b77;
    }
    .order-dialog-required{
        margin-left: 6px;
        padding: 0 5px;
        font-size: 11px;
        color: #f2352e;
        background: rgba(242,53,46,.08);
        border-radius: 3px;
    }
    .order-dialog-select{
        height: 38px;
        background: #fff;
        cursor: pointer;
    }
    .order-dialog-error{
        margin-top: 5px;
        font-size: 12px;
        color: #f2352e;
    }
    .order-return-reason{
        margin-top: 6px;
        color: #5c6b77;
    }
    .order-dialog-foot{
        display: flex;
        justify-content: flex-end;
        padding: 0 24px 20px;
    }
    .order-dialog-btn{
        margin-left: 12px;
        padding: 9px 22px;
        font-size: 14px;
        border-radius: 6px;
        cursor: pointer;
    }
    .order-dialog-btn.ghost{
        color: #5c6b77;
        background: #f5f7fa;
        border: 1px solid #e2e7ed;
    }
    .order-dialog-btn.primary{
        color: #fff;
        background: #f2352e;
    }
    .order-dialog-btn.disabled{
        background: #e6a5a2;
        cursor: not-allowed;
    }
    @media (max-width: 640px){
        .orders{
            margin: 12px;
        }
        .order-head,
        .order-items,
        .order-foot,
        .order-actions{
            padding-left: 16px;
            padding-right: 16px;
        }
        .order-ship-tip,
        .order-done-tip,
        .order-return-tip{
            margin-left: 16px;
            margin-right: 16px;
        }
        .order-foot{
            flex-direction: column;
        }
        .order-sum{
            margin-top: 10px;
            text-align: left;
        }
        .order-item-price,
        .order-item-count{
            width: 56px;
        }
        .order-item-cost{
            width: 76px;
        }
        .order-dialog{
            width: 90%;
        }
    }
</style>
