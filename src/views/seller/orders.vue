<template>
    <div class="seller-page">
        <div class="page-head">
            <div>
                <h1>订单管理</h1>
                <p>{{ shopName || '我的店铺' }} · 只查看和处理自己店铺的订单。订单 7 态：待付款 → 待发货 → 待收货 → 已完成，另有已取消 / 退货中 / 已退货。买家付款后进入待发货，付款约 {{ autoShipLabel }}后仍未发货系统会自动发货；发货后约 {{ deliverLabel }}送达，买家确认收货后订单完成。标注「七天无理由」的订单买家申请退货时系统自动通过并退款，标注「需商家同意」的订单需在此审核。</p>
            </div>
            <div class="btn ghost" @click="fetchOrders">刷新订单</div>
        </div>

        <div class="page-tip" v-if="pageTip">{{ pageTip }}</div>

        <!-- 状态筛选 -->
        <div class="tabs">
            <div class="tab" v-for="tab in tabs" :key="tab.key"
                 :class="{ on: activeTab === tab.key }"
                 @click="activeTab = tab.key">
                {{ tab.label }}
                <span class="tab-count" v-if="tab.count > 0">{{ tab.count }}</span>
            </div>
        </div>

        <div class="empty" v-if="loading">加载中…</div>
        <div class="empty" v-else-if="!filteredOrders.length">暂无相关订单</div>

        <div class="order-card" v-for="order in filteredOrders" :key="order.id">
            <div class="order-head">
                <div class="order-head-left">
                    <span class="order-no">订单号 {{ order.orderNo }}</span>
                    <span class="order-time">下单时间 {{ order.createdAt }}</span>
                </div>
                <span class="status-badge" :class="'st-' + order.status">{{ statusText(order.status, order) }}</span>
            </div>

            <!-- 售后政策 -->
            <div class="order-policy-line">
                <span class="order-policy-tag" :class="order.returnPolicy === 'seven_days' ? 'seven' : 'review'">
                    {{ order.returnPolicy === 'seven_days' ? '✓ 七天无理由退货' : '退货需商家同意' }}
                </span>
                <span class="order-policy-sub">
                    {{ order.returnPolicy === 'seven_days'
                        ? '整单商品支持七天无理由：签收 7 天内买家申请会自动通过、极速退款并回补库存，无需卖家审核'
                        : '整单含需商家同意的商品：买家申请退货后进入「退货审核」，由卖家同意或驳回' }}
                </span>
            </div>

            <!-- 状态说明 -->
            <div class="order-note note-orange" v-if="order.status === 'pending_payment'">
                买家已下单但尚未完成支付（应付 ¥{{ order.payAmount }}）。付款后订单自动进入「待发货」，超时未支付系统会自动取消并释放库存，请勿提前发货。
            </div>
            <div class="order-note note-blue" v-if="order.status === 'pending'">
                <template v-if="order.paymentMethod === 'cod'">买家已下单（货到付款，签收时收款），</template>
                <template v-else>买家已付款（{{ order.paidAt }}），</template>
                等待卖家发货。付款约 {{ autoShipLabel }}后仍未发货，系统将自动发货；发货后约 {{ deliverLabel }}送达，买家确认收货后订单变为「已完成」。
            </div>
            <div class="order-note note-orange" v-if="order.status === 'shipping' && !order.arrived">
                <template v-if="order.autoShipped">商家超时未发货，平台已自动发货（运单号 {{ order.trackingNo }}），运输中。</template>
                <template v-else>已发货，运输中。</template>
                预计 {{ order.deliverAt }} 送达买家。
            </div>
            <div class="order-note note-green" v-if="order.status === 'shipping' && order.arrived">
                包裹已于 {{ order.arrivedAt || order.deliverAt }} 送达，等待买家确认收货，确认后订单变为「已完成」。买家可申请退货{{ order.returnPolicy === 'seven_days' ? '（七天无理由，系统自动处理）' : '（需商家审核）' }}。
            </div>
            <div class="order-note note-green" v-if="order.status === 'completed'">
                买家已于 {{ order.confirmedAt }} 确认收货，订单已完成。签收 7 天内买家仍可申请退货{{ order.returnPolicy === 'seven_days' ? '（七天无理由，系统自动处理）' : '（需商家审核）' }}。
            </div>
            <div class="order-note note-gray" v-if="order.status === 'cancelled'">
                订单已取消（{{ order.cancelledAt }}）：{{ order.cancelReason || '已取消' }}。库存与销量已回补<template v-if="order.paymentStatus === 'refunded'">，¥{{ order.payAmount }} 已原路退回买家</template>。
            </div>
            <div class="order-note note-purple" v-if="order.status === 'return_pending'">
                <template v-if="order.returnFromStatus === 'pending'">买家申请退款（商家尚未发货），原因：{{ order.returnReason }}。请审核是否同意退款。</template>
                <template v-else-if="order.returnFromStatus === 'shipping' && !order.arrivedAt">买家申请退款（商品运输中、尚未送达），原因：{{ order.returnReason }}。请审核是否同意退款。</template>
                <template v-else-if="order.returnFromStatus === 'completed'">买家在订单完成后申请退货，原因：{{ order.returnReason }}。请审核是否同意退货。</template>
                <template v-else>买家申请退货（包裹已送达，待确认收货），原因：{{ order.returnReason }}。请审核是否同意退货。</template>
            </div>
            <div class="order-note note-gray" v-if="order.status === 'returned'">
                <span class="order-auto-badge" v-if="order.returnAuto">七天无理由 · 系统自动通过</span>
                <template v-if="order.returnFromStatus === 'pending'">未发货已退款（{{ order.returnedAt }}），退款 ¥{{ order.payAmount }} 原路退回；</template>
                <template v-else-if="order.returnFromStatus === 'shipping' && !order.arrivedAt">运输途中已退款（{{ order.returnedAt }}），退款 ¥{{ order.payAmount }} 原路退回；</template>
                <template v-else>已退货（{{ order.returnedAt }}），退款 ¥{{ order.payAmount }} 原路退回；</template>
                库存与销量已回补，活动优惠券不返还。
            </div>
            <div class="order-reject" v-if="order.status !== 'return_pending' && order.status !== 'returned' && order.returnRejectReason">
                上次{{ order.status === 'completed' || (order.status === 'shipping' && order.arrived) ? '退货' : '退款' }}申请已驳回：{{ order.returnRejectReason }}
            </div>

            <!-- 买家 / 收货信息 -->
            <div class="order-meta">
                <div class="meta-item">
                    <span class="meta-label">买家账号</span>
                    <span class="meta-value strong">{{ order.username }}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">收货人</span>
                    <span class="meta-value strong">{{ order.recipient || '—' }}</span>
                    <span class="meta-phone" v-if="order.phone">{{ order.phone }}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">收货地址</span>
                    <span class="meta-value">{{ order.address }}</span>
                </div>
                <div class="meta-item" v-if="order.shippedAt">
                    <span class="meta-label">发货时间</span>
                    <span class="meta-value">{{ order.shippedAt }}</span>
                </div>
                <div class="meta-item" v-if="order.carrier || order.trackingNo">
                    <span class="meta-label">物流</span>
                    <span class="meta-value strong">{{ order.carrier || '快递' }}</span>
                    <span class="meta-phone" v-if="order.trackingNo">运单号 {{ order.trackingNo }}</span>
                </div>
                <div class="meta-item" v-if="order.confirmedAt">
                    <span class="meta-label">确认收货</span>
                    <span class="meta-value">{{ order.confirmedAt }}</span>
                </div>
            </div>

            <!-- 商品明细 -->
            <div class="order-items">
                <div class="order-item" v-for="(item, index) in order.items" :key="index">
                    <img :src="item.image" :alt="item.name">
                    <div class="item-name">{{ item.name }}</div>
                    <div class="item-price">￥ {{ item.cost }}</div>
                    <div class="item-count">× {{ item.count }}</div>
                    <div class="item-cost">￥ {{ item.cost * item.count }}</div>
                </div>
            </div>

            <!-- 金额与操作 -->
            <div class="order-foot">
                <div class="order-sum">
                    <span>商品总额 ¥{{ order.goodsAmount }}</span>
                    <span v-if="order.discount">优惠 -¥{{ order.discount }}（{{ order.couponCode }}）</span>
                    <span class="pay">实付 ¥{{ order.payAmount }}</span>
                </div>
                <div class="order-actions">
                    <template v-if="order.status === 'pending'">
                        <span class="action-hint">发货后约 2 分钟自动送达</span>
                        <span class="btn primary" :class="{ disabled: actingId === order.id }"
                              @click="openShip(order)">发 货</span>
                    </template>
                    <template v-else-if="order.status === 'return_pending'">
                        <span class="btn ghost" @click="openReject(order)">驳回申请</span>
                        <span class="btn danger" :class="{ disabled: actingId === order.id }"
                              @click="approveReturn(order)">{{ actingId === order.id ? '处理中…' : ((order.returnFromStatus === 'shipping' && order.arrivedAt ? '同意退货' : (order.returnFromStatus === 'pending' || order.returnFromStatus === 'shipping' ? '同意退款' : '同意退货'))) }}</span>
                    </template>
                    <template v-else>
                        <span class="action-disabled">{{ actionHint(order.status) }}</span>
                    </template>
                </div>
            </div>
        </div>

        <!-- 发货弹窗：填写承运商与运单号 -->
        <div class="mask" v-if="shipTarget" @click.self="closeShip">
            <div class="dialog">
                <div class="dialog-title">订单发货</div>
                <div class="dialog-body">
                    <p class="dialog-line">
                        订单号：{{ shipTarget.orderNo }}<br>
                        收货人：{{ shipTarget.recipient || '—' }} {{ shipTarget.phone }}<br>
                        收货地址：{{ shipTarget.address }}
                    </p>
                    <div class="label">承运商</div>
                    <select class="input" v-model="shipForm.carrier">
                        <option value="">暂不填写承运商</option>
                        <option v-for="c in carriers" :key="c" :value="c">{{ c }}</option>
                    </select>
                    <div class="label">运单号 <span class="optional">选填 · 4~40 位字母、数字或减号</span></div>
                    <input class="input" v-model="shipForm.trackingNo" maxlength="40"
                           placeholder="如 SF1234567890，填写后会展示给买家" @input="shipError = ''">
                    <div class="form-error" v-if="shipError">{{ shipError }}</div>
                    <p class="dialog-note">确认发货后订单进入「运输中」，买家可在订单页看到物流时间线与运单信息，约 2 分钟后自动送达。</p>
                </div>
                <div class="dialog-foot">
                    <span class="btn ghost" @click="closeShip">取消</span>
                    <span class="btn primary" :class="{ disabled: actingId === shipTarget.id }"
                          @click="submitShip">{{ actingId === shipTarget.id ? '发货中…' : '确认发货' }}</span>
                </div>
            </div>
        </div>

        <!-- 驳回退货弹窗 -->
        <div class="mask" v-if="rejectTarget" @click.self="closeReject">
            <div class="dialog small">
                <div class="dialog-title">驳回{{ (rejectTarget.returnFromStatus === 'pending' || (rejectTarget.returnFromStatus === 'shipping' && !rejectTarget.arrivedAt)) ? '退款' : '退货' }}申请</div>
                <div class="dialog-body">
                    <p class="dialog-line">
                        订单号：{{ rejectTarget.orderNo }}<br>
                        买家{{ (rejectTarget.returnFromStatus === 'pending' || (rejectTarget.returnFromStatus === 'shipping' && !rejectTarget.arrivedAt)) ? '退款' : '退货' }}原因：{{ rejectTarget.returnReason }}
                    </p>
                    <div class="label">驳回原因 <span class="req">必填</span></div>
                    <textarea class="input" rows="3" v-model="rejectReason"
                              placeholder="请填写驳回原因，买家会在订单页看到"
                              @input="rejectError = ''"></textarea>
                    <div class="form-error" v-if="rejectError">{{ rejectError }}</div>
                </div>
                <div class="dialog-foot">
                    <span class="btn ghost" @click="closeReject">取消</span>
                    <span class="btn danger" :class="{ disabled: actingId === rejectTarget.id }"
                          @click="submitReject">{{ actingId === rejectTarget.id ? '提交中…' : '确认驳回' }}</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../../api';
    export default {
        name: "seller-orders",
        data(){
            return {
                orders: [],
                counts: { pending_payment: 0, pending: 0, shipping: 0, completed: 0, cancelled: 0, return_pending: 0, returned: 0 },
                loading: true,
                activeTab: '',
                pageTip: '',
                actingId: null,
                timer: null,
                rejectTarget: null,
                rejectReason: '',
                rejectError: '',
                // 发货弹窗
                shipTarget: null,
                shipForm: { carrier: '', trackingNo: '' },
                shipError: '',
                carriers: ['顺丰速运', '中通快递', '圆通速递', '申通快递', '韵达快递', '京东物流', '邮政 EMS', '极兔速递'],
                // 超时自动发货 / 自动送达时效（秒），由服务端返回
                autoShipDelaySeconds: 300,
                deliverDelaySeconds: 120
            }
        },
        computed: {
            autoShipLabel(){
                return this.delayLabel(this.autoShipDelaySeconds);
            },
            deliverLabel(){
                return this.delayLabel(this.deliverDelaySeconds);
            },
            shopName(){
                return this.$store.state.shopName || '';
            },
            tabs(){
                return [
                    { key: '', label: '全部', count: this.orders.length },
                    { key: 'pending_payment', label: '待付款', count: this.counts.pending_payment || 0 },
                    { key: 'pending', label: '待发货', count: this.counts.pending || 0 },
                    { key: 'shipping', label: '待收货', count: this.counts.shipping || 0 },
                    { key: 'completed', label: '已完成', count: this.counts.completed || 0 },
                    { key: 'return_pending', label: '退款/退货审核', count: this.counts.return_pending || 0 },
                    { key: 'returned', label: '已退货', count: this.counts.returned || 0 },
                    { key: 'cancelled', label: '已取消', count: this.counts.cancelled || 0 }
                ];
            },
            filteredOrders(){
                if(!this.activeTab) return this.orders;
                return this.orders.filter(o => o.status === this.activeTab);
            }
        },
        created(){
            this.fetchOrders();
            // 每 5 秒刷新一次，及时看到新订单和自动送达
            this.timer = setInterval(() => this.fetchOrders(true), 5000);
        },
        beforeDestroy(){
            if(this.timer) clearInterval(this.timer);
        },
        methods: {
            // 秒数 -> 中文时长文案
            delayLabel(seconds){
                const n = Math.max(1, Math.round(Number(seconds) || 0));
                if(n % 60 === 0) return (n / 60) + ' 分钟';
                if(n > 60) return Math.floor(n / 60) + ' 分 ' + (n % 60) + ' 秒';
                return n + ' 秒';
            },
            fetchOrders(silent){
                api('/api/seller/orders').then(result => {
                    this.loading = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        if(!silent) this.pageTip = result.data.message || '订单加载失败';
                        return;
                    }
                    this.orders = result.data.orders || [];
                    this.counts = result.data.counts || this.counts;
                    if(result.data.autoShipDelaySeconds) this.autoShipDelaySeconds = Number(result.data.autoShipDelaySeconds);
                    if(result.data.deliverDelaySeconds) this.deliverDelaySeconds = Number(result.data.deliverDelaySeconds);
                }).catch(() => {
                    this.loading = false;
                    if(!silent) this.pageTip = '网络异常，请确认后端服务已启动';
                });
            },
            statusText(status, order){
                if(status === 'pending_payment') return '待付款';
                if(status === 'pending') return '待发货';
                if(status === 'shipping') return (order && order.arrived) ? '待收货 · 待确认' : '待收货';
                if(status === 'completed') return '已完成';
                if(status === 'cancelled') return '已取消';
                if(status === 'return_pending'){
                    const from = order && order.returnFromStatus;
                    const pre = from === 'pending' || (from === 'shipping' && !(order && order.arrivedAt));
                    return pre ? '退款审核' : '退货审核';
                }
                if(status === 'returned') return '已退货';
                return status;
            },
            actionHint(status){
                if(status === 'pending_payment') return '等待买家付款，付款后才能发货';
                if(status === 'shipping') return '待收货，运输中 / 送达后等待买家确认收货';
                if(status === 'completed') return '买家已确认收货，订单已完成';
                if(status === 'cancelled') return '订单已取消';
                if(status === 'returned') return '该订单已退货';
                return '';
            },
            // 打开发货弹窗
            openShip(order){
                if(this.actingId) return;
                this.shipTarget = order;
                this.shipForm = { carrier: '', trackingNo: '' };
                this.shipError = '';
                this.pageTip = '';
            },
            closeShip(){
                if(this.actingId) return;
                this.shipTarget = null;
                this.shipForm = { carrier: '', trackingNo: '' };
                this.shipError = '';
            },
            // 发货：待发货 -> 运输中（可带承运商与运单号）
            submitShip(){
                if(!this.shipTarget || this.actingId) return;
                this.shipError = '';
                const carrier = String(this.shipForm.carrier || '').trim();
                const trackingNo = String(this.shipForm.trackingNo || '').trim();
                if(trackingNo && !/^[A-Za-z0-9-]{4,40}$/.test(trackingNo)){
                    this.shipError = '运单号格式有误（4~40 位字母、数字或减号）';
                    return;
                }
                const orderId = this.shipTarget.id;
                this.actingId = orderId;
                api('/api/seller/orders/' + orderId + '/ship', {
                    method: 'POST',
                    body: JSON.stringify({ carrier: carrier, trackingNo: trackingNo })
                }).then(result => {
                    this.actingId = null;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.shipError = result.data.message || '发货失败';
                        return;
                    }
                    this.shipTarget = null;
                    this.shipForm = { carrier: '', trackingNo: '' };
                    this.pageTip = result.data.message || '发货成功';
                    this.fetchOrders();
                }).catch(() => {
                    this.actingId = null;
                    this.shipError = '网络异常，请稍后重试';
                });
            },
            // 同意退货：退货审核中 -> 已退货（回补库存，优惠券不返还）
            approveReturn(order){
                if(this.actingId) return;
                this.actingId = order.id;
                this.pageTip = '';
                api('/api/seller/orders/' + order.id + '/return/approve', { method: 'POST' }).then(result => {
                    this.actingId = null;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.pageTip = result.data.message || '操作失败';
                        return;
                    }
                    this.pageTip = (result.data.message || '已同意退货')
                        + (result.data.couponTip ? '；' + result.data.couponTip : '');
                    this.fetchOrders();
                }).catch(() => {
                    this.actingId = null;
                    this.pageTip = '网络异常，请稍后重试';
                });
            },
            openReject(order){
                this.rejectTarget = order;
                this.rejectReason = '';
                this.rejectError = '';
            },
            closeReject(){
                if(this.actingId) return;
                this.rejectTarget = null;
                this.rejectReason = '';
                this.rejectError = '';
            },
            submitReject(){
                if(!this.rejectTarget || this.actingId) return;
                const reason = this.rejectReason.trim();
                if(!reason){
                    this.rejectError = '请填写驳回原因';
                    return;
                }
                this.actingId = this.rejectTarget.id;
                api('/api/seller/orders/' + this.rejectTarget.id + '/return/reject', {
                    method: 'POST',
                    body: JSON.stringify({ reason: reason })
                }).then(result => {
                    this.actingId = null;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.rejectError = result.data.message || '操作失败';
                        return;
                    }
                    this.rejectTarget = null;
                    this.rejectReason = '';
                    this.pageTip = result.data.message || '已驳回退货申请';
                    this.fetchOrders();
                }).catch(() => {
                    this.actingId = null;
                    this.rejectError = '网络异常，请稍后重试';
                });
            }
        }
    }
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
    }
    .page-tip{
        margin-bottom: 12px;
        padding: 10px 14px;
        font-size: 13px;
        color: #8a5a00;
        background: #fff8e6;
        border: 1px solid #ffe2a8;
        border-radius: 6px;
    }
    .tabs{
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 14px;
    }
    .tab{
        padding: 7px 16px;
        font-size: 13px;
        color: #5c6b77;
        background: #fff;
        border: 1px solid #e2e7ed;
        border-radius: 18px;
        cursor: pointer;
        user-select: none;
        transition: all .18s;
    }
    .tab:hover{
        color: #2d8cf0;
        border-color: #b9d9fb;
    }
    .tab.on{
        color: #fff;
        background: #2d8cf0;
        border-color: #2d8cf0;
    }
    .tab-count{
        display: inline-block;
        margin-left: 4px;
        padding: 0 6px;
        min-width: 16px;
        line-height: 16px;
        font-size: 11px;
        text-align: center;
        color: #2d8cf0;
        background: #eaf3ff;
        border-radius: 8px;
    }
    .tab.on .tab-count{
        color: #2d8cf0;
        background: #fff;
    }
    .empty{
        padding: 64px 0;
        text-align: center;
        color: #8b96a3;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 10px;
    }
    .order-card{
        margin-bottom: 14px;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 10px;
        overflow: hidden;
    }
    .order-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 14px 22px;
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
    .status-badge{
        display: inline-block;
        padding: 3px 12px;
        font-size: 12px;
        border-radius: 20px;
        white-space: nowrap;
    }
    .st-pending_payment{ color: #c2410c; background: #fff1e6; border: 1px solid #ffd4b3; }
    .st-pending{ color: #1f6fd0; background: #eaf3ff; border: 1px solid #c2dcfb; }
    .st-shipping{ color: #b26a00; background: #fff4e0; border: 1px solid #ffddad; }
    .st-completed,
    .st-delivered{ color: #0f8a4d; background: #eaf7f0; border: 1px solid #bfe6d2; }
    .st-cancelled{ color: #77828f; background: #f1f3f6; border: 1px solid #dde2e8; }
    .st-return_pending{ color: #7a4bb5; background: #f4eeff; border: 1px solid #dccbf5; }
    .st-returned{ color: #77828f; background: #f1f3f6; border: 1px solid #dde2e8; }
    .order-policy-line{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        padding: 0 32px 10px;
    }
    .order-policy-tag{
        flex: none;
        padding: 2px 9px;
        font-size: 11.5px;
        font-weight: 600;
        border-radius: 999px;
        border: 1px solid transparent;
    }
    .order-policy-tag.seven{
        color: #0f8a4d;
        background: #eefaf2;
        border-color: #c5ecd8;
    }
    .order-policy-tag.review{
        color: #b25a08;
        background: #fff6e8;
        border-color: #ffe1bd;
    }
    .order-policy-sub{
        font-size: 12px;
        color: #8b96a3;
        line-height: 1.5;
    }
    .order-auto-badge{
        display: inline-block;
        margin-right: 6px;
        padding: 1px 8px;
        font-size: 11.5px;
        font-weight: 600;
        color: #0f8a4d;
        background: #eefaf2;
        border: 1px solid #c5ecd8;
        border-radius: 999px;
    }
    .order-note{
        margin: 14px 22px 0;
        padding: 10px 14px;
        font-size: 13px;
        line-height: 1.7;
        border-radius: 6px;
    }
    .note-blue{ color: #1f6fd0; background: #f3f8ff; border: 1px solid #cfe2fb; }
    .note-orange{ color: #8a5a00; background: #fffaf0; border: 1px solid #ffe6bd; }
    .note-green{ color: #0f8a4d; background: #f2fbf6; border: 1px solid #cdeedb; }
    .note-purple{ color: #6b3fa0; background: #f8f4ff; border: 1px solid #e2d4f7; }
    .note-gray{ color: #5c6b77; background: #f7f8fa; border: 1px solid #e6eaef; }
    .order-reject{
        margin: 10px 22px 0;
        padding: 8px 14px;
        font-size: 12.5px;
        color: #b26a00;
        background: #fff8ea;
        border: 1px solid #ffe2a8;
        border-radius: 6px;
    }
    .order-meta{
        display: flex;
        flex-wrap: wrap;
        padding: 12px 22px 4px;
        font-size: 13px;
        color: #5c6b77;
    }
    .meta-item{
        margin-right: 28px;
        margin-bottom: 8px;
    }
    .meta-label{
        margin-right: 8px;
        padding: 1px 6px;
        font-size: 12px;
        color: #2d8cf0;
        background: rgba(45,140,240,.08);
        border-radius: 3px;
    }
    .meta-value{
        color: #3c4854;
    }
    .meta-value.strong{
        color: #222;
        font-weight: 600;
    }
    .meta-phone{
        margin-left: 8px;
        color: #5c6b77;
    }
    .order-items{
        padding: 4px 22px;
    }
    .order-item{
        display: flex;
        align-items: center;
        padding: 9px 0;
        border-bottom: 1px dashed #eef1f5;
    }
    .order-item:last-child{
        border-bottom: none;
    }
    .order-item img{
        width: 46px;
        height: 46px;
        object-fit: contain;
        border: 1px solid #eef1f5;
        border-radius: 6px;
        background: #fafbfc;
    }
    .item-name{
        flex: 1;
        padding: 0 14px;
        font-size: 13px;
        color: #333;
    }
    .item-price,
    .item-count{
        width: 80px;
        font-size: 12px;
        color: #8b96a3;
        text-align: center;
    }
    .item-cost{
        width: 90px;
        font-size: 13px;
        color: #f2352e;
        text-align: right;
    }
    .order-foot{
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 22px 16px;
        border-top: 1px solid #f1f4f8;
    }
    .order-sum{
        font-size: 13px;
        color: #8b96a3;
    }
    .order-sum span{
        margin-right: 14px;
    }
    .order-sum .pay{
        color: #f2352e;
        font-size: 15px;
    }
    .order-actions{
        display: flex;
        align-items: center;
    }
    .action-hint{
        margin-right: 12px;
        font-size: 12px;
        color: #b4bdc7;
    }
    .action-disabled{
        font-size: 13px;
        color: #b4bdc7;
    }
    .btn{
        display: inline-block;
        padding: 8px 20px;
        font-size: 13px;
        border-radius: 7px;
        cursor: pointer;
        user-select: none;
        transition: opacity .18s, filter .18s;
    }
    .btn:hover{
        filter: brightness(1.03);
    }
    .btn.primary{
        color: #fff;
        background: #2d8cf0;
    }
    .btn.ghost{
        color: #5c6b77;
        background: #f5f7fa;
        border: 1px solid #e2e7ed;
    }
    .btn.danger{
        color: #fff;
        background: #f2352e;
    }
    .btn.disabled{
        opacity: .6;
        cursor: not-allowed;
    }
    /* 弹窗 */
    .mask{
        position: fixed;
        top: 0; left: 0; right: 0; bottom: 0;
        z-index: 99;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(17, 24, 39, .45);
        padding: 20px;
    }
    .dialog{
        width: 440px;
        max-width: 100%;
        background: #fff;
        border-radius: 12px;
        box-shadow: 0 20px 50px rgba(0,0,0,.2);
    }
    .dialog-title{
        padding: 18px 24px;
        font-size: 16px;
        color: #222;
        border-bottom: 1px solid #eef1f5;
    }
    .dialog-body{
        padding: 18px 24px;
    }
    .dialog-line{
        margin: 0 0 12px;
        font-size: 13px;
        line-height: 1.8;
        color: #5c6b77;
    }
    .dialog-foot{
        display: flex;
        justify-content: flex-end;
        padding: 0 24px 20px;
    }
    .dialog-foot .btn{
        margin-left: 10px;
    }
    .label{
        margin-bottom: 6px;
        font-size: 13px;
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
        padding: 9px 12px;
        font-family: inherit;
        font-size: 13px;
        line-height: 1.6;
        color: #222;
        border: 1px solid #dddee1;
        border-radius: 6px;
        outline: none;
        resize: vertical;
    }
    .input:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.12);
    }
    .form-error{
        margin-top: 8px;
        padding: 9px 12px;
        font-size: 13px;
        color: #d92d20;
        background: #fef3f2;
        border: 1px solid #fde2df;
        border-radius: 6px;
    }
    .optional{
        margin-left: 4px;
        font-size: 11px;
        font-weight: 400;
        color: #9aa5b1;
    }
    .dialog-note{
        margin: 10px 0 0;
        font-size: 12px;
        line-height: 1.7;
        color: #8b96a3;
    }
    .dialog select.input{
        height: 36px;
    }
    @media (max-width: 720px){
        .seller-page{ margin: 12px; }
        .page-head{ flex-direction: column; align-items: flex-start; }
        .page-head .btn{ margin-top: 10px; }
        .order-foot{ flex-direction: column; align-items: flex-start; }
        .order-actions{ margin-top: 10px; }
        .item-price, .item-count{ display: none; }
    }
</style>
