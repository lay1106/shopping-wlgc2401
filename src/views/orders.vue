<template>
    <div class="orders">
        <div class="orders-header">
            <div class="orders-header-title">我的订单</div>
            <div class="orders-header-right">
                <span class="orders-refresh" @click="fetchOrders">刷新</span>
                <span class="orders-header-desc" v-if="orders.length">共 {{ orders.length }} 笔订单</span>
            </div>
        </div>

        <div class="orders-pay-banner" v-if="pendingPayCount > 0">
            <span class="orders-confirm-icon">💳</span>
            你有 <b>{{ pendingPayCount }}</b> 笔订单待付款，超时未支付将自动取消，请尽快完成支付
        </div>

        <div class="orders-confirm-banner" v-if="pendingConfirmCount > 0">
            <span class="orders-confirm-icon">📦</span>
            你有 <b>{{ pendingConfirmCount }}</b> 笔订单已送达，确认收货后订单完成，还可以评价商品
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
                    <span class="order-shop">{{ order.shopName || order.seller }}</span>
                    <span class="order-time">下单时间 {{ order.createdAt }}</span>
                </div>
                <span class="order-status" :class="'status-' + order.status">
                    {{ statusText(order.status, order) }}
                </span>
            </div>

            <!-- 物流 / 售后进度时间线 -->
            <div class="order-timeline">
                <div class="tl-step" v-for="(s, i) in timeline(order)" :key="i" :class="s.state">
                    <span class="tl-dot"></span>
                    <div class="tl-text">
                        <b>{{ s.label }}</b>
                        <small v-if="s.time">{{ s.time }}</small>
                        <small v-else-if="s.hint">{{ s.hint }}</small>
                    </div>
                </div>
            </div>

            <!-- 售后政策标识：七天无理由 / 退货需商家同意 -->
            <div class="order-policy-bar">
                <span class="order-policy-tag" :class="order.returnPolicy === 'seven_days' ? 'seven' : 'review'">
                    {{ order.returnPolicy === 'seven_days' ? '✓ 七天无理由退货' : '退货需商家同意' }}
                </span>
                <span class="order-policy-text">
                    {{ order.returnPolicy === 'seven_days'
                        ? '签收后 7 天内申请自动通过、极速退款；活动优惠券不返还'
                        : '提交退货申请后由商家审核，通过后按原支付方式退款' }}
                </span>
            </div>

            <!-- 待付款：支付倒计时 -->
            <div class="order-pay-tip" v-if="order.status === 'pending_payment'">
                <span class="order-pay-tip-title">订单已提交，等待付款</span>
                请在 <b>{{ payRemainText(order) }}</b> 内完成支付（应付 ¥{{ order.payAmount }}），超时未支付订单将自动取消并释放库存；如不再需要也可直接取消订单。
            </div>

            <!-- 待发货：等待商家发货 -->
            <div class="order-pending-tip" v-if="order.status === 'pending'">
                <template v-if="order.paymentMethod === 'cod'">订单已提交（货到付款，签收时付款），</template>
                <template v-else>订单已支付成功（{{ order.paidAt }}），</template>
                正在等待商家发货（付款约 {{ autoShipLabel }}后商家仍未发货将自动发货，发货后约 {{ deliverLabel }}送达）
            </div>

            <!-- 已取消 -->
            <div class="order-cancel-tip" v-if="order.status === 'cancelled'">
                订单已于 {{ order.cancelledAt }} 取消{{ order.cancelReason ? '（' + order.cancelReason + '）' : '' }}，库存已释放。
                <template v-if="order.paymentStatus === 'refunded'">已支付的 ¥{{ order.payAmount }} 将按原支付方式退回。</template>
                <template v-if="order.couponCode">活动优惠券不可返还（本单使用的 {{ order.couponCode }} 已失效）。</template>
            </div>

            <!-- 待收货：运输中倒计时 / 已送达待确认 -->
            <div class="order-ship-tip" v-if="order.status === 'shipping' && !order.arrived">
                <span class="order-ship-dot"></span>
                <span v-if="order.autoShipped">
                    商家超时未发货，平台已自动发货<template v-if="order.trackingNo">（运单号 {{ order.trackingNo }}）</template>，正在运输中，预计 <b>{{ remainText(order) }}</b> 后送达
                </span>
                <span v-else>
                    商家已发货<template v-if="order.carrier || order.trackingNo">（{{ order.carrier || '快递' }}<template v-if="order.trackingNo"> · 运单号 {{ order.trackingNo }}</template>）</template>，正在运输中，预计 <b>{{ remainText(order) }}</b> 后送达
                </span>
            </div>
            <div class="order-arrived-tip" v-if="order.status === 'shipping' && order.arrived">
                包裹已于 {{ order.arrivedAt || order.deliverAt }} 送达<template v-if="order.carrier || order.trackingNo">（{{ order.autoShipped ? '平台自动发货' : (order.carrier || '快递') }}<template v-if="order.trackingNo"> · 运单号 {{ order.trackingNo }}</template>）</template>。
                <template v-if="order.returnRejectReason">上次退货申请被商家驳回：{{ order.returnRejectReason }}。</template>
                <template v-else>请核对商品后点击「确认收货」，确认后订单完成；如有问题可在下方申请退货。</template>
            </div>

            <!-- 退货审核中 -->
            <div class="order-return-pending-tip" v-if="order.status === 'return_pending'">
                <template v-if="order.returnFromStatus === 'pending'">商家尚未发货，退款申请已提交，等待商家审核（申请原因：{{ order.returnReason }}）。</template>
                <template v-else-if="order.returnFromStatus === 'shipping' && !order.arrivedAt">商品运输中，退款申请已提交，等待商家审核（申请原因：{{ order.returnReason }}）。</template>
                <template v-else>退货申请已提交，等待商家审核（申请原因：{{ order.returnReason }}）。</template>
                审核通过后，退款 ¥{{ order.payAmount }} 按原支付方式退回。
            </div>

            <!-- 已完成 / 已退货信息 -->
            <div class="order-done-tip" v-if="order.status === 'completed'">
                订单已于 {{ order.confirmedAt || order.arrivedAt }} 确认收货，交易已完成。签收后 7 天内仍可申请退货；活动优惠券不可返还。
                <div class="order-reject-tip" v-if="order.returnRejectReason">
                    上次退货申请被商家驳回：{{ order.returnRejectReason }}
                </div>
            </div>
            <div class="order-return-tip" v-if="order.status === 'returned'">
                <span class="order-auto-tag" v-if="order.returnAuto">七天无理由 · 系统自动通过</span>
                <template v-if="order.returnFromStatus === 'pending'">
                    商家尚未发货，已于 {{ order.returnedAt }} {{ order.returnAuto ? '极速退款成功' : '退款成功' }}，退款 ¥{{ order.payAmount }} 按原支付方式退回
                </template>
                <template v-else-if="order.returnFromStatus === 'shipping' && !order.arrivedAt">
                    商品运输途中申请，已于 {{ order.returnedAt }} {{ order.returnAuto ? '极速退款成功（无需签收）' : '退款成功' }}，退款 ¥{{ order.payAmount }} 按原支付方式退回
                </template>
                <template v-else>
                    已于 {{ order.returnedAt }} 退货成功，退款 ¥{{ order.payAmount }} 按原支付方式退回
                </template>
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

            <!-- 退货 / 审核进度可视化 -->
            <div class="return-flow" v-if="showReturnFlow(order)">
                <div class="rf-step" v-for="(s, i) in returnFlow(order)" :key="i" :class="s.state">
                    <span class="rf-index">{{ i + 1 }}</span>
                    <div class="rf-info">
                        <b>{{ s.label }}</b>
                        <small>{{ s.desc }}</small>
                    </div>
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
                    <div class="order-item-review" v-if="canReview(order)">
                        <span class="order-reviewed" v-if="item.reviewed">已评价 {{ starsText(item.review.rating) }}</span>
                        <span class="order-review-btn" v-else @click="openReview(order, item)">评价商品</span>
                        <div class="order-review-imgs" v-if="item.reviewed && item.review.images && item.review.images.length">
                            <img v-for="(img, idx) in item.review.images" :key="idx"
                                 :src="img" :alt="'买家晒图 ' + (idx + 1)" loading="lazy">
                        </div>
                    </div>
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
                    <span v-if="order.shippingFee">运费 +¥{{ order.shippingFee }}</span>
                    <span>{{ payMethodText(order) }}</span>
                    <span class="order-pay">{{ ['unpaid', 'cod', 'closed'].indexOf(order.paymentStatus) > -1 ? '应付' : '实付' }} ¥{{ order.payAmount }}</span>
                </div>
            </div>

            <!-- 操作（按状态展示不同按钮） -->
            <!-- 待付款：模拟支付 / 取消订单 -->
            <div class="order-actions" v-if="order.status === 'pending_payment'">
                <span class="order-pay-btn" :class="{ disabled: actingId === order.id }"
                      @click="payOrder(order)">{{ actingId === order.id ? '处理中…' : '立即支付 ¥' + money(order.payAmount) }}</span>
                <span class="order-cancel-btn" @click="openCancel(order)">取消订单</span>
                <span class="order-return-hint">支持{{ order.paymentMethod === 'cod' ? '货到付款' : '在线支付（模拟支付）' }}；超时未支付订单将自动取消并回补库存</span>
            </div>
            <!-- 待收货（包裹已送达）：确认收货 -> 已完成 -->
            <div class="order-actions" v-else-if="order.status === 'shipping' && order.arrived">
                <span class="order-confirm-btn"
                      :class="{ disabled: actingId === order.id }"
                      @click="confirmReceipt(order)">{{ actingId === order.id ? '处理中…' : '确认收货' }}</span>
                <span class="order-return-btn" @click="openReturn(order)">申请退货</span>
                <span class="order-return-hint">{{ order.returnPolicy === 'seven_days'
                    ? '确认收货后订单完成并可评价；签收 7 天内申请退货自动通过、极速退款；活动优惠券不可返还'
                    : '确认收货后订单完成并可评价；退货需商家同意，活动优惠券不可返还' }}</span>
                <span class="order-reject-inline" v-if="order.returnRejectReason">上次退货申请被商家驳回：{{ order.returnRejectReason }}</span>
            </div>
            <!-- 待收货（运输途中）：可申请退款 -->
            <div class="order-actions" v-else-if="order.status === 'shipping'">
                <span class="order-return-btn" @click="openReturn(order)">申请退款</span>
                <span class="order-return-hint">{{ order.returnPolicy === 'seven_days'
                    ? '商品尚未送达：本单支持七天无理由，现在申请立即极速退款，无需商家审核；活动优惠券不可返还'
                    : '商品运输中：退款需商家同意，提交后由商家审核，活动优惠券不可返还' }}</span>
                <span class="order-reject-inline" v-if="order.returnRejectReason">上次退款申请被商家驳回：{{ order.returnRejectReason }}</span>
            </div>
            <!-- 已完成：可申请售后 -->
            <div class="order-actions" v-else-if="order.status === 'completed'">
                <span class="order-confirmed">✓ 交易已完成</span>
                <span class="order-return-btn" @click="openReturn(order)">申请退货</span>
                <span class="order-return-hint">{{ order.returnPolicy === 'seven_days'
                    ? (order.sevenDayOpen ? '签收未超过 7 天：申请退货自动通过、极速退款；活动优惠券不可返还' : '已超过签收后 7 天：退货申请需商家审核；活动优惠券不可返还')
                    : '退货需商家同意，提交后由商家审核，活动优惠券不可返还' }}</span>
                <span class="order-reject-inline" v-if="order.returnRejectReason">上次退货申请被商家驳回：{{ order.returnRejectReason }}</span>
            </div>
            <div class="order-actions" v-else-if="order.status === 'return_pending'">
                <span class="order-return-disabled">退款申请审核中，请耐心等待商家处理</span>
            </div>
            <div class="order-actions" v-else-if="order.status === 'pending'">
                <span class="order-return-btn" @click="openReturn(order)">申请退款</span>
                <span class="order-cancel-btn" @click="openCancel(order)">取消订单</span>
                <span class="order-return-hint">{{ order.returnPolicy === 'seven_days'
                    ? '商家尚未发货：申请退款立即极速退款，无需商家审核；也可直接取消订单。活动优惠券不可返还'
                    : '商家尚未发货：退款需商家同意，提交后由商家审核；也可直接取消订单。活动优惠券不可返还' }}</span>
                <span class="order-reject-inline" v-if="order.returnRejectReason">上次退款申请被商家驳回：{{ order.returnRejectReason }}</span>
            </div>
            <div class="order-actions" v-else-if="order.status === 'cancelled'">
                <span class="order-return-disabled">订单已取消，交易关闭</span>
            </div>
            <div class="order-actions" v-else>
                <span class="order-return-disabled">该订单已退货</span>
            </div>
            <div class="order-contact-line">
                <span class="order-contact-hint">对商品、物流或售后有疑问？可直接给卖家留言</span>
                <button type="button" class="order-contact-btn" @click="openChat(order)">
                    <span>💬</span> 联系卖家
                </button>
            </div>
        </div>

        <!-- 取消订单确认弹窗 -->
        <div class="order-mask" v-if="cancelTarget" @click.self="closeCancel">
            <div class="order-dialog cancel-dialog">
                <div class="order-dialog-title">取消订单</div>
                <div class="order-dialog-body">
                    <p class="order-dialog-line">
                        订单号：{{ cancelTarget.orderNo }}<br>
                        订单金额：<b>¥{{ cancelTarget.payAmount }}</b>
                    </p>
                    <p class="order-dialog-warn" v-if="cancelTarget.status === 'pending_payment'">
                        订单尚未付款，取消后将释放占用的库存与销量。
                    </p>
                    <p class="order-dialog-warn" v-else-if="cancelTarget.paymentMethod === 'cod'">
                        订单为货到付款且商家尚未发货，取消后将释放占用的库存与销量。
                    </p>
                    <p class="order-dialog-warn" v-else>
                        订单已付款且商家尚未发货，取消后 ¥{{ cancelTarget.payAmount }} 将按原支付方式退回。
                    </p>
                    <p class="order-dialog-warn" v-if="cancelTarget.couponCode">
                        注意：本单使用了活动优惠券 {{ cancelTarget.couponCode }}，<b>活动优惠券不可返还</b>。
                    </p>
                </div>
                <div class="order-dialog-foot">
                    <span class="order-dialog-btn ghost" @click="closeCancel">再想想</span>
                    <span class="order-dialog-btn primary cancel-confirm-btn"
                          :class="{ disabled: cancelling }"
                          @click="submitCancel">{{ cancelling ? '取消中…' : '确认取消' }}</span>
                </div>
            </div>
        </div>

        <!-- 退货确认弹窗 -->
        <div class="order-mask" v-if="returnTarget" @click.self="closeReturn">
            <div class="order-dialog">
                <div class="order-dialog-title">{{ returnDialogPre ? '申请退款' : '申请退货' }}</div>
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
                    <div class="order-return-policy"
                         :class="returnTarget.returnPolicy === 'seven_days' ? 'seven' : 'review'">
                        <b v-if="returnTarget.status === 'pending'">商家尚未发货 · {{ returnTarget.returnPolicy === 'seven_days' ? '支持七天无理由退款' : '退款需商家同意' }}</b>
                        <b v-else-if="returnTarget.status === 'shipping' && !returnTarget.arrived">商品运输中（未送达） · {{ returnTarget.returnPolicy === 'seven_days' ? '支持七天无理由退款' : '退款需商家同意' }}</b>
                        <b v-else>{{ returnTarget.returnPolicy === 'seven_days' ? '本单支持七天无理由退货' : '本单退货需商家同意' }}</b>
                        <span v-if="returnTarget.returnPolicy === 'seven_days'">
                            <template v-if="returnTarget.status === 'pending'">提交后系统自动通过并极速退款，无需等待商家审核，库存自动回补；活动优惠券不返还。</template>
                            <template v-else-if="returnTarget.status === 'shipping' && !returnTarget.arrived">提交后系统自动通过并极速退款（无需签收），无需等待商家审核；活动优惠券不返还。</template>
                            <template v-else-if="returnTarget.sevenDayOpen">签收未超过 7 天：提交后系统自动通过并极速退款，无需等待商家审核；活动优惠券不返还。</template>
                            <template v-else>已超过签收后 7 天：提交后进入「退货申请中」，需等待商家审核。</template>
                        </span>
                        <span v-else-if="returnTarget.status === 'pending'">提交后进入「退款申请中」，商家同意后才会退款并将订单改为「已退货」；活动优惠券不返还。</span>
                        <span v-else-if="returnTarget.status === 'shipping' && !returnTarget.arrived">提交后进入「退款申请中」，商家同意后才会退款并将订单改为「已退货」；活动优惠券不返还。</span>
                        <span v-else>提交后进入「退货申请中」，商家审核通过后才会退款并将订单改为「已退货」；活动优惠券不返还。</span>
                    </div>
                    <div class="order-dialog-field">
                        <div class="order-dialog-label">
                            {{ returnDialogPre ? '退款原因' : '退货原因' }}
                            <span class="order-dialog-required">必填</span>
                        </div>
                        <select class="order-dialog-input order-dialog-select"
                                :class="{ invalid: returnReasonError }"
                                v-model="returnReason"
                                @change="returnReasonError = ''">
                            <option value="" disabled>请选择{{ returnDialogPre ? '退款' : '退货' }}原因</option>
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
                          @click="submitReturn">{{ returning ? '提交中…' : (returnTarget.returnPolicy === 'seven_days' && returnTarget.sevenDayOpen ? '提交并极速退款' : '提交申请') }}</span>
                </div>
            </div>
        </div>

        <!-- 评价商品弹窗 -->
        <div class="order-mask" v-if="reviewTarget" @click.self="closeReview">
            <div class="order-dialog">
                <div class="order-dialog-title">评价商品</div>
                <div class="order-dialog-body">
                    <div class="review-target">
                        <img :src="reviewTarget.item.image" :alt="reviewTarget.item.name">
                        <div>
                            <div class="review-target-name">{{ reviewTarget.item.name }}</div>
                            <div class="review-target-sub">订单号 {{ reviewTarget.order.orderNo }}</div>
                        </div>
                    </div>
                    <div class="order-dialog-field">
                        <div class="order-dialog-label">商品评分 <span class="order-dialog-required">必填</span></div>
                        <div class="review-stars">
                            <span v-for="n in 5" :key="n"
                                  class="review-star"
                                  :class="{ on: n <= reviewRating }"
                                  @click="reviewRating = n">★</span>
                            <span class="review-star-text">{{ ratingText(reviewRating) }}</span>
                        </div>
                    </div>
                    <div class="order-dialog-field">
                        <div class="order-dialog-label">评价内容 <span class="order-dialog-required">必填</span></div>
                        <textarea class="order-dialog-input"
                                  rows="4"
                                  maxlength="300"
                                  v-model="reviewContent"
                                  placeholder="说说这件商品的使用感受，帮助其他买家参考"
                                  @input="reviewError = ''"></textarea>
                        <div class="review-count">{{ reviewContent.length }}/300</div>
                        <div class="order-dialog-error" v-if="reviewError">{{ reviewError }}</div>
                    </div>
                    <div class="order-dialog-field">
                        <div class="order-dialog-label">晒图 <span class="order-dialog-optional">选填 · 最多 3 张</span></div>
                        <div class="review-upload">
                            <div class="review-upload-item" v-for="(img, i) in reviewImages" :key="i">
                                <img :src="img" :alt="'晒图 ' + (i + 1)">
                                <button type="button" class="review-upload-del" title="移除"
                                        :disabled="uploading" @click="removeReviewImage(i)">✕</button>
                            </div>
                            <label class="review-upload-add" v-if="reviewImages.length < 3"
                                   :class="{ disabled: uploading }">
                                <span>{{ uploading ? '上传中…' : '+ 添加图片' }}</span>
                                <input type="file" accept="image/jpeg,image/png,image/webp" multiple
                                       :disabled="uploading" @change="onReviewFiles">
                            </label>
                        </div>
                        <div class="review-upload-tip">支持 JPG / PNG / WebP，会自动压缩后上传</div>
                        <div class="order-dialog-error" v-if="uploadError">{{ uploadError }}</div>
                    </div>
                </div>
                <div class="order-dialog-foot">
                    <span class="order-dialog-btn ghost" @click="closeReview">取消</span>
                    <span class="order-dialog-btn primary review-submit"
                          :class="{ disabled: reviewing }"
                          @click="submitReview">{{ reviewing ? '提交中…' : '提交评价' }}</span>
                </div>
            </div>
        </div>

        <!-- 联系卖家：购买后订单 / 售后咨询 -->
        <chat-dialog :visible="chatVisible"
                     :order-id="chatOrderId"
                     @close="closeChat" />
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../api';
    import ChatDialog from '../components/chat-dialog.vue';
    export default {
        name: "orders",
        components: { ChatDialog },
        data(){
            return {
                orders: [],
                loading: true,
                // 本地秒表：用来把服务端返回的剩余秒数往下减
                tick: 0,
                // 轮询计数：每 4 秒拉一次最新状态（商家发货 / 审核结果）
                pollCount: 0,
                timer: null,
                refreshing: false,
                pageTip: '',
                // 退货弹窗
                returnTarget: null,
                returnReasons: [
                    '七天无理由退货',
                    '商品与描述不符',
                    '商品存在质量问题',
                    '尺寸 / 型号不合适',
                    '不想要了 / 拍错了',
                    '其他原因'
                ],
                returnReason: '',
                returnReasonDetail: '',
                returnReasonError: '',
                returning: false,
                // 评价商品弹窗
                reviewTarget: null,
                reviewRating: 5,
                reviewContent: '',
                reviewError: '',
                reviewing: false,
                // 评价晒图（上传后拿到的 /uploads/ 地址）
                reviewImages: [],
                uploading: false,
                uploadError: '',
                // 已送达待确认收货的订单数 / 待付款订单数
                pendingConfirmCount: 0,
                pendingPayCount: 0,
                // 自动发货 / 自动送达 / 待付款时限（秒），由服务端返回，用于提示文案
                autoShipDelaySeconds: 300,
                deliverDelaySeconds: 120,
                payTimeoutSeconds: 1800,
                actingId: null,
                // 取消订单确认弹窗
                cancelTarget: null,
                cancelling: false,
                // 联系卖家对话框（购买后订单 / 售后咨询）
                chatVisible: false,
                chatOrderId: 0
            }
        },
        computed: {
            username(){
                return this.$store.state.username || '';
            },
            // 超时未发货自动发货的时长文案（如「1 分钟」）
            autoShipLabel(){
                return this.delayLabel(this.autoShipDelaySeconds);
            },
            // 发货后自动送达的时长文案（如「2 分钟」）
            deliverLabel(){
                return this.delayLabel(this.deliverDelaySeconds);
            },
            // 售后弹窗是否为「发货前 / 未送达」的退款申请
            returnDialogPre(){
                const t = this.returnTarget;
                return !!t && (t.status === 'pending' || (t.status === 'shipping' && !t.arrived));
            },
            hasShipping(){
                return this.orders.some(o => o.status === 'shipping' && !o.arrived);
            },
            hasPendingPay(){
                return this.orders.some(o => o.status === 'pending_payment');
            },
            hasActive(){
                return this.orders.some(o =>
                    o.status === 'pending_payment' || o.status === 'pending' || o.status === 'shipping' || o.status === 'return_pending'
                );
            }
        },
        created(){
            this.fetchOrders();
            // 每秒走一格：倒计时到 0 时自动去服务端拉最新状态（自动送达 / 超时未支付自动取消）
            // 另外每 4 秒轮询一次，及时看到商家发货 / 退货审核结果
            this.timer = setInterval(() => {
                this.pollCount++;
                if(this.hasShipping || this.hasPendingPay) this.tick++;
                if(this.hasShipping){
                    const allArrived = this.orders
                        .filter(o => o.status === 'shipping' && !o.arrived)
                        .every(o => this.remainOf(o) <= 0);
                    if(allArrived && !this.refreshing){
                        this.fetchOrders();
                        return;
                    }
                }
                if(this.hasPendingPay){
                    const allExpired = this.orders
                        .filter(o => o.status === 'pending_payment')
                        .every(o => this.payRemainOf(o) <= 0);
                    if(allExpired && !this.refreshing){
                        this.fetchOrders();
                        return;
                    }
                }
                if(this.pollCount >= 4){
                    this.pollCount = 0;
                    if(this.hasActive && !this.refreshing){
                        this.fetchOrders();
                    }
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
            // 秒数 -> 中文时长文案
            delayLabel(seconds){
                const n = Math.max(1, Math.round(Number(seconds) || 0));
                if(n % 60 === 0) return (n / 60) + ' 分钟';
                if(n > 60) return Math.floor(n / 60) + ' 分 ' + (n % 60) + ' 秒';
                return n + ' 秒';
            },
            fetchOrders(){
                if(!this.username){
                    this.loading = false;
                    return;
                }
                if(this.refreshing) return;
                this.refreshing = true;
                api('/api/orders').then(result => {
                        this.loading = false;
                        this.refreshing = false;
                        if(handleUnauthorized(result)) return;
                        if(!result.ok){
                            this.pageTip = result.data.message || '订单加载失败';
                            return;
                        }
                        this.orders = result.data.orders || [];
                        this.pendingConfirmCount = Number(result.data.pendingConfirmCount) || 0;
                        this.pendingPayCount = Number(result.data.pendingPayCount) || 0;
                        if(result.data.payTimeoutSeconds) this.payTimeoutSeconds = Number(result.data.payTimeoutSeconds);
                        if(result.data.autoShipDelaySeconds) this.autoShipDelaySeconds = Number(result.data.autoShipDelaySeconds);
                        if(result.data.deliverDelaySeconds) this.deliverDelaySeconds = Number(result.data.deliverDelaySeconds);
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
            // 待付款剩余秒数（服务端基数 - 本地已走的秒数）
            payRemainOf(order){
                return Math.max(0, (order.payRemainSeconds || 0) - this.tick);
            },
            payRemainText(order){
                const total = this.payRemainOf(order);
                const m = Math.floor(total / 60);
                const s = total % 60;
                if(m >= 60) return Math.floor(m / 60) + ' 小时 ' + (m % 60) + ' 分';
                return m + ' 分 ' + String(s).padStart(2, '0') + ' 秒';
            },
            // 是否可评价：已完成，或待收货且包裹已送达
            canReview(order){
                return order.status === 'completed' || (order.status === 'shipping' && !!order.arrived);
            },
            payMethodText(order){
                const m = order.paymentMethod === 'cod' ? '货到付款' : '在线支付';
                const st = order.paymentStatus;
                if(st === 'unpaid') return m + ' · 待付款';
                if(st === 'paid') return m + ' · 已付款';
                if(st === 'refunded') return m + ' · 已退款';
                if(st === 'cod') return m + '（签收时付款）';
                if(st === 'closed') return m + ' · 未付款已关闭';
                return m;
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
                    return pre ? '退款审核中' : '退货审核中';
                }
                if(status === 'returned') return '已退货';
                return status;
            },
            // 物流 / 售后进度时间线
            timeline(order){
                const s = order.status;
                const steps = [{ label: '提交订单', time: order.createdAt, state: 'done' }];
                const paidStep = () => {
                    if(order.paymentMethod === 'cod') return { label: '货到付款（签收时付款）', state: 'done' };
                    return { label: '支付成功', time: order.paidAt, state: 'done' };
                };
                if(s === 'pending_payment'){
                    steps.push({ label: '等待付款', state: 'active', hint: '剩余 ' + this.payRemainText(order) });
                    steps.push({ label: '商家发货', state: 'todo' });
                    steps.push({ label: '确认收货', state: 'todo' });
                    return steps;
                }
                if(s === 'cancelled'){
                    if(order.paidAt && order.paymentMethod !== 'cod'){
                        steps.push({ label: '支付成功', time: order.paidAt, state: 'done' });
                    }
                    steps.push({ label: '订单已取消', time: order.cancelledAt, state: 'active' });
                    steps.push({ label: '交易关闭', state: 'todo' });
                    return steps;
                }
                if(s === 'pending'){
                    steps.push(paidStep());
                    steps.push({ label: '等待商家发货', state: 'active', hint: '付款约 ' + this.autoShipLabel + '后系统自动发货' });
                    steps.push({ label: '待收货', state: 'todo' });
                    steps.push({ label: '确认收货', state: 'todo' });
                    return steps;
                }
                const from = order.returnFromStatus || '';
                const preReturn = (s === 'return_pending' || s === 'returned')
                    && (from === 'pending' || (from === 'shipping' && !order.arrivedAt));
                if(preReturn && from === 'pending'){
                    // 未发货就申请退款：没有发货 / 送达环节
                    steps.push(paidStep());
                    steps.push({ label: '商家未发货', state: 'done' });
                    steps.push(s === 'returned'
                        ? { label: '已退款 · 交易关闭', time: order.returnedAt, state: 'active' }
                        : { label: '退款申请中', state: 'active', hint: '等待商家审核' });
                    return steps;
                }
                // 已进入发货之后的状态：自动发货 / 商家发货 / 老订单已发货（无发货时间）
                steps.push(paidStep());
                const shipLabel = order.autoShipped ? '系统自动发货' : (order.shippedAt ? '商家发货' : '已发货');
                steps.push({ label: shipLabel, time: order.shippedAt || '', state: 'done' });
                const arrivedTime = order.arrivedAt || order.deliverAt;
                if(s === 'shipping'){
                    if(order.arrived){
                        steps.push({ label: '包裹已送达', time: arrivedTime, state: 'done' });
                        steps.push({ label: '确认收货', state: 'active', hint: '确认收货后订单完成' });
                    }else{
                        steps.push({ label: '运输中（待收货）', state: 'active', hint: '预计 ' + this.remainText(order) + ' 后送达' });
                        steps.push({ label: '确认收货', state: 'todo' });
                    }
                }else if(s === 'completed'){
                    steps.push({ label: '包裹已送达', time: arrivedTime, state: 'done' });
                    steps.push({ label: '已确认收货 · 交易完成', time: order.confirmedAt || arrivedTime, state: 'done' });
                }else if(s === 'return_pending'){
                    if(preReturn){
                        steps.push({ label: '运输中（待收货）', state: 'done', hint: '商品尚未送达' });
                        steps.push({ label: '退款申请中', state: 'active', hint: '等待商家审核' });
                    }else{
                        steps.push({ label: '包裹已送达', time: arrivedTime, state: 'done' });
                        steps.push({ label: '退货申请中', state: 'active', hint: '等待商家审核' });
                    }
                }else if(s === 'returned'){
                    // 已退款的订单时间线直接收尾到「已退款 / 已退货 · 已退款」
                    steps.push(preReturn
                        ? { label: '已退款 · 交易关闭', time: order.returnedAt, state: 'active' }
                        : { label: '已退货 · 已退款', time: order.returnedAt, state: 'active' });
                }
                return steps;
            },
            // 是否需要展示退货审核进度条
            showReturnFlow(order){
                return order.status === 'return_pending'
                    || order.status === 'returned'
                    || ((order.status === 'shipping' || order.status === 'completed') && !!order.returnRejectReason);
            },
            // 退货 / 审核进度步骤
            returnFlow(order){
                const refund = '¥' + this.money(order.payAmount);
                const from = order.returnFromStatus || '';
                const pre = from === 'pending' || (from === 'shipping' && !order.arrivedAt);
                const scene = from === 'pending'
                    ? '商家尚未发货 · '
                    : (pre ? '商品运输中（未送达） · ' : '');
                const applyLabel = pre ? '提交退款申请' : '提交退货申请';
                const applyDesc = scene + '原因：' + (order.returnReason || '—');
                if(order.status === 'return_pending'){
                    return [
                        { label: applyLabel, desc: applyDesc, state: 'done' },
                        { label: '商家审核中', desc: '审核通过后退款 ' + refund + ' 原路退回', state: 'active' },
                        { label: '退款完成', desc: '审核通过后订单变为「已退货」', state: 'todo' }
                    ];
                }
                if(order.status === 'returned'){
                    if(order.returnAuto){
                        return [
                            { label: applyLabel, desc: applyDesc, state: 'done' },
                            { label: '七天无理由自动审核通过', desc: (order.returnedAt || '—') + ' · 系统自动通过，无需商家审核', state: 'done' },
                            { label: '退款完成', desc: '已极速退款 ' + refund + '，库存已回补' + (order.couponCode ? '，活动优惠券不返还' : ''), state: 'done' }
                        ];
                    }
                    return [
                        { label: applyLabel, desc: applyDesc, state: 'done' },
                        { label: '商家审核通过', desc: order.returnedAt || '—', state: 'done' },
                        { label: '退款完成', desc: '已退款 ' + refund + '，库存已回补' + (order.couponCode ? '，活动优惠券不返还' : ''), state: 'done' }
                    ];
                }
                return [
                    { label: applyLabel, desc: applyDesc, state: 'done' },
                    { label: '商家驳回申请', desc: '驳回原因：' + order.returnRejectReason, state: 'reject' },
                    { label: '流程结束', desc: '如仍有问题可重新申请或联系商家', state: 'todo' }
                ];
            },
            money(n){
                const v = Math.round((Number(n) || 0) * 100) / 100;
                return Number.isInteger(v) ? String(v) : v.toFixed(2);
            },
            // 确认收货：待收货（已送达）-> 已完成
            confirmReceipt(order){
                if(this.actingId) return;
                this.actingId = order.id;
                this.pageTip = '';
                api('/api/orders/' + order.id + '/confirm', { method: 'POST' })
                    .then(result => {
                        this.actingId = null;
                        if(handleUnauthorized(result)) return;
                        if(!result.ok){
                            this.pageTip = result.data.message || '确认收货失败';
                            return;
                        }
                        this.pageTip = result.data.message || '已确认收货';
                        this.fetchOrders();
                    })
                    .catch(() => {
                        this.actingId = null;
                        this.pageTip = '网络异常，请稍后重试';
                    });
            },
            // 模拟支付：待付款 -> 待发货
            payOrder(order){
                if(this.actingId) return;
                this.actingId = order.id;
                this.pageTip = '';
                api('/api/orders/' + order.id + '/pay', { method: 'POST' })
                    .then(result => {
                        this.actingId = null;
                        if(handleUnauthorized(result)) return;
                        if(!result.ok){
                            this.pageTip = result.data.message || '支付失败';
                            this.fetchOrders();
                            return;
                        }
                        this.pageTip = result.data.message || '支付成功，等待商家发货';
                        this.fetchOrders();
                    })
                    .catch(() => {
                        this.actingId = null;
                        this.pageTip = '网络异常，请稍后重试';
                    });
            },
            // 取消订单确认弹窗
            openCancel(order){
                this.cancelTarget = order;
                this.pageTip = '';
            },
            closeCancel(){
                if(this.cancelling) return;
                this.cancelTarget = null;
            },
            submitCancel(){
                if(!this.cancelTarget || this.cancelling) return;
                const orderId = this.cancelTarget.id;
                this.cancelling = true;
                api('/api/orders/' + orderId + '/cancel', {
                    method: 'POST',
                    body: JSON.stringify({ reason: '买家取消订单' })
                }).then(result => {
                    this.cancelling = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.pageTip = result.data.message || '取消订单失败';
                        return;
                    }
                    this.cancelTarget = null;
                    this.pageTip = result.data.message || '订单已取消';
                    this.fetchOrders();
                }).catch(() => {
                    this.cancelling = false;
                    this.pageTip = '网络异常，请稍后重试';
                });
            },
            openChat(order){
                this.chatOrderId = order.id;
                this.chatVisible = true;
            },
            closeChat(){
                this.chatVisible = false;
                this.chatOrderId = 0;
                this.fetchOrders(true);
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
            starsText(rating){
                const n = Math.max(0, Math.min(5, Number(rating) || 0));
                return '★'.repeat(n) + '☆'.repeat(5 - n);
            },
            ratingText(rating){
                if(rating >= 5) return '非常满意';
                if(rating === 4) return '比较满意';
                if(rating === 3) return '一般';
                if(rating === 2) return '不太满意';
                return '不满意';
            },
            openReview(order, item){
                this.reviewTarget = { order: order, item: item };
                this.reviewRating = 5;
                this.reviewContent = '';
                this.reviewError = '';
                this.reviewImages = [];
                this.uploadError = '';
                this.uploading = false;
                this.pageTip = '';
            },
            closeReview(){
                if(this.reviewing) return;
                this.reviewTarget = null;
                this.reviewContent = '';
                this.reviewError = '';
                this.reviewImages = [];
                this.uploadError = '';
            },
            removeReviewImage(index){
                if(this.uploading) return;
                this.reviewImages.splice(index, 1);
            },
            // 把选中的图片压缩成 JPEG dataUrl（最长边 900px），减小上传体积
            compressImage(file){
                return new Promise((resolve, reject) => {
                    const url = URL.createObjectURL(file);
                    const img = new Image();
                    img.onload = () => {
                        try {
                            const maxSide = 900;
                            let w = img.naturalWidth || img.width;
                            let h = img.naturalHeight || img.height;
                            if(!w || !h){
                                URL.revokeObjectURL(url);
                                reject(new Error('图片尺寸异常'));
                                return;
                            }
                            const scale = Math.min(1, maxSide / Math.max(w, h));
                            w = Math.max(1, Math.round(w * scale));
                            h = Math.max(1, Math.round(h * scale));
                            const canvas = document.createElement('canvas');
                            canvas.width = w;
                            canvas.height = h;
                            const ctx = canvas.getContext('2d');
                            ctx.fillStyle = '#ffffff';
                            ctx.fillRect(0, 0, w, h);
                            ctx.drawImage(img, 0, 0, w, h);
                            const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
                            URL.revokeObjectURL(url);
                            resolve(dataUrl);
                        } catch (e) {
                            URL.revokeObjectURL(url);
                            reject(e);
                        }
                    };
                    img.onerror = () => {
                        URL.revokeObjectURL(url);
                        reject(new Error('图片读取失败'));
                    };
                    img.src = url;
                });
            },
            onReviewFiles(e){
                const input = e.target;
                const files = Array.prototype.slice.call(input.files || []);
                input.value = '';
                if(!files.length || this.uploading) return;
                this.uploadError = '';
                const slots = 3 - this.reviewImages.length;
                if(slots <= 0){
                    this.uploadError = '最多上传 3 张晒图';
                    return;
                }
                const picked = files.slice(0, slots);
                if(files.length > slots){
                    this.uploadError = '最多上传 3 张晒图，已只保留前 ' + slots + ' 张';
                }
                const allow = ['image/jpeg', 'image/png', 'image/webp'];
                const valid = picked.filter(f => allow.indexOf(f.type) > -1);
                if(!valid.length){
                    this.uploadError = '仅支持 JPG / PNG / WebP 图片';
                    return;
                }
                this.uploading = true;
                let chain = Promise.resolve();
                valid.forEach(file => {
                    chain = chain.then(() =>
                        this.compressImage(file).then(dataUrl =>
                            api('/api/uploads', {
                                method: 'POST',
                                body: JSON.stringify({ dataUrl: dataUrl })
                            })
                        ).then(result => {
                            if(handleUnauthorized(result)) throw new Error('登录已失效');
                            if(!result.ok) throw new Error(result.data.message || '图片上传失败');
                            if(this.reviewImages.length < 3){
                                this.reviewImages.push(result.data.url || result.data.image || (result.data.data && result.data.data.url) || '');
                            }
                        })
                    );
                });
                chain.then(() => {
                    this.reviewImages = this.reviewImages.filter(u => !!u);
                    this.uploading = false;
                }).catch(err => {
                    this.uploading = false;
                    this.uploadError = (err && err.message) || '图片上传失败，请重试';
                });
            },
            submitReview(){
                if(!this.reviewTarget || this.reviewing) return;
                this.reviewError = '';
                if(this.uploading){
                    this.reviewError = '图片正在上传，请稍候再提交';
                    return;
                }
                const content = this.reviewContent.trim();
                if(content.length < 2){
                    this.reviewError = '请填写至少 2 个字的评价内容';
                    return;
                }
                if(content.length > 300){
                    this.reviewError = '评价内容不能超过 300 个字';
                    return;
                }
                const orderId = this.reviewTarget.order.id;
                const productId = this.reviewTarget.item.id;
                this.reviewing = true;
                api('/api/orders/' + orderId + '/reviews', {
                    method: 'POST',
                    body: JSON.stringify({
                        productId: productId,
                        rating: this.reviewRating,
                        content: content,
                        images: this.reviewImages.slice(0, 3)
                    })
                }).then(result => {
                      this.reviewing = false;
                      if(handleUnauthorized(result)) return;
                      if(!result.ok){
                          this.reviewError = result.data.message || '评价提交失败';
                          return;
                      }
                      this.reviewTarget = null;
                      this.reviewContent = '';
                      this.reviewImages = [];
                      this.pageTip = result.data.message || '评价成功，感谢你的反馈';
                      this.fetchOrders();
                  })
                  .catch(() => {
                      this.reviewing = false;
                      this.reviewError = '网络异常，请稍后重试';
                  });
            },
            submitReturn(){
                if(!this.returnTarget || this.returning) return;

                // 退货原因必填：先选原因，选「其他原因」时还要填具体说明
                this.returnReasonError = '';
                const actionName = this.returnDialogPre ? '退款' : '退货';
                if(!this.returnReason){
                    this.returnReasonError = '请选择' + actionName + '原因';
                    return;
                }
                let reason = this.returnReason;
                if(this.returnReason === '其他原因'){
                    const detail = this.returnReasonDetail.trim();
                    if(!detail){
                        this.returnReasonError = '请填写具体' + actionName + '原因';
                        return;
                    }
                    reason = '其他：' + detail;
                }

                this.returning = true;
                api('/api/orders/' + this.returnTarget.id + '/return', {
                    method: 'POST',
                    body: JSON.stringify({ reason: reason })
                }).then(result => {
                      this.returning = false;
                      if(handleUnauthorized(result)) return;
                      if(!result.ok){
                          this.pageTip = result.data.message || '退货申请提交失败';
                          return;
                      }
                      this.returnTarget = null;
                      this.returnReason = '';
                      this.returnReasonDetail = '';
                      // 提交成功：自动通过（七天无理由）或等待商家审核，文案均由服务端返回
                      this.pageTip = result.data.message || '退货申请已提交，等待商家审核';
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
    .orders-header-right{
        display: flex;
        align-items: center;
    }
    .orders-refresh{
        margin-right: 14px;
        padding: 4px 14px;
        font-size: 13px;
        color: #2d8cf0;
        border: 1px solid #2d8cf0;
        border-radius: 14px;
        cursor: pointer;
        transition: all .18s;
    }
    .orders-refresh:hover{
        color: #fff;
        background: #2d8cf0;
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
    .status-pending_payment{
        color: #c2410c;
        background: #fff1e6;
        border: 1px solid #ffd4b3;
    }
    .status-pending{
        color: #1f6fd0;
        background: #eaf3ff;
        border: 1px solid #c2dcfb;
    }
    .status-shipping{
        color: #b26a00;
        background: #fff4e0;
        border: 1px solid #ffddad;
    }
    .status-completed,
    .status-delivered{
        color: #0f8a4d;
        background: #eaf7f0;
        border: 1px solid #bfe6d2;
    }
    .status-cancelled{
        color: #77828f;
        background: #f1f3f6;
        border: 1px solid #dde2e8;
    }
    .status-return_pending{
        color: #7a4bb5;
        background: #f4eeff;
        border: 1px solid #dccbf5;
    }
    .status-returned{
        color: #77828f;
        background: #f1f3f6;
        border: 1px solid #dde2e8;
    }
    /* 待付款 / 取消 / 已送达提示条 */
    .orders-pay-banner{
        display: flex;
        align-items: center;
        margin: 16px 32px 0;
        padding: 11px 16px;
        font-size: 13px;
        color: #9a3412;
        background: #fff7ed;
        border: 1px solid #fed7aa;
        border-radius: 8px;
    }
    .orders-pay-banner b{
        margin: 0 4px;
        color: #ea580c;
    }
    .order-pay-tip{
        margin: 14px 32px 0;
        padding: 10px 14px;
        font-size: 13px;
        line-height: 1.7;
        color: #9a3412;
        background: #fff7ed;
        border: 1px solid #fed7aa;
        border-radius: 6px;
    }
    .order-pay-tip-title{
        display: inline-block;
        margin-right: 8px;
        font-weight: 700;
        color: #ea580c;
    }
    .order-pay-tip b{
        color: #ea580c;
    }
    .order-arrived-tip{
        margin: 14px 32px 0;
        padding: 10px 14px;
        font-size: 13px;
        line-height: 1.7;
        color: #0f8a4d;
        background: #f2fbf6;
        border: 1px solid #cdeedb;
        border-radius: 6px;
    }
    .order-cancel-tip{
        margin: 14px 32px 0;
        padding: 10px 14px;
        font-size: 13px;
        line-height: 1.7;
        color: #77828f;
        background: #f7f8fa;
        border: 1px solid #e6eaef;
        border-radius: 6px;
    }
    /* 状态提示条 */
    .order-pending-tip{
        margin: 14px 32px 0;
        padding: 10px 14px;
        font-size: 13px;
        color: #1f6fd0;
        background: #f3f8ff;
        border: 1px solid #cfe2fb;
        border-radius: 6px;
    }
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
    .order-return-pending-tip{
        margin: 14px 32px 0;
        padding: 10px 14px;
        font-size: 13px;
        line-height: 1.7;
        color: #6b3fa0;
        background: #f8f4ff;
        border: 1px solid #e2d4f7;
        border-radius: 6px;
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
    .order-reject-tip{
        margin-top: 6px;
        color: #b26a00;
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
        flex-wrap: wrap;
        gap: 6px 0;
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
    .order-reject-inline{
        flex: 1 1 100%;
        margin-top: 4px;
        font-size: 12px;
        color: #c0392b;
        text-align: right;
    }
    .order-return-disabled{
        font-size: 13px;
        color: #b4bdc7;
    }
    /* 售后政策标识 */
    .order-policy-bar{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        margin: 0 32px 10px;
        padding: 7px 12px;
        background: #fafbfd;
        border: 1px solid #eef1f5;
        border-radius: 8px;
        font-size: 12px;
        color: #5c6875;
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
    .order-policy-text{
        line-height: 1.55;
    }
    .order-auto-tag{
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
    /* 联系卖家 */
    .order-contact-line{
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 10px;
        padding: 0 32px 16px;
    }
    .order-contact-hint{
        font-size: 12px;
        color: #9aa5b1;
    }
    .order-contact-btn{
        flex: none;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 32px;
        padding: 0 14px;
        font-size: 12.5px;
        color: #2d8cf0;
        background: #f2f7ff;
        border: 1px solid #cfe4ff;
        border-radius: 8px;
        cursor: pointer;
        transition: all .16s;
    }
    .order-contact-btn:hover{
        background: #e6f1ff;
        border-color: #9fc8ff;
    }
    .order-contact-btn span{ font-size: 13px; }
    .order-return-policy{
        margin: 10px 0 4px;
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid #e6ebf2;
        background: #fafbfd;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .order-return-policy.seven{
        background: #f3fbf6;
        border-color: #d5f0e1;
    }
    .order-return-policy.review{
        background: #fffaf3;
        border-color: #ffe6c9;
    }
    .order-return-policy b{
        font-size: 13px;
        color: #1f2a37;
    }
    .order-return-policy.seven b{ color: #0f8a4d; }
    .order-return-policy.review b{ color: #b25a08; }
    .order-return-policy span{
        font-size: 12px;
        line-height: 1.6;
        color: #5c6875;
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
        margin: 0 0 10px;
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
    .order-dialog-note{
        margin: 0 0 14px;
        padding: 10px 12px;
        font-size: 12.5px;
        line-height: 1.7;
        color: #1f6fd0;
        background: #f3f8ff;
        border: 1px solid #cfe2fb;
        border-radius: 6px;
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
    /* 店铺与评价 */
    .order-shop{
        margin-left: 14px;
        padding: 2px 10px;
        font-size: 12px;
        color: #2d8cf0;
        background: rgba(45,140,240,.08);
        border: 1px solid rgba(45,140,240,.18);
        border-radius: 12px;
    }
    .order-item-review{
        width: 120px;
        text-align: right;
        font-size: 12px;
    }
    .order-review-btn{
        display: inline-block;
        padding: 4px 12px;
        color: #2d8cf0;
        border: 1px solid #2d8cf0;
        border-radius: 14px;
        cursor: pointer;
        transition: all .18s;
    }
    .order-review-btn:hover{
        color: #fff;
        background: #2d8cf0;
    }
    .order-reviewed{
        color: #b26a00;
        white-space: nowrap;
    }
    .review-target{
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 14px;
        padding: 10px 12px;
        background: #f7f9fc;
        border-radius: 8px;
    }
    .review-target img{
        width: 52px;
        height: 52px;
        object-fit: contain;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 6px;
    }
    .review-target-name{
        font-size: 14px;
        font-weight: 600;
        color: #1f2a37;
    }
    .review-target-sub{
        margin-top: 4px;
        font-size: 12px;
        color: #9aa5b1;
    }
    .review-stars{
        display: flex;
        align-items: center;
        gap: 4px;
    }
    .review-star{
        font-size: 26px;
        line-height: 1;
        color: #dfe4ea;
        cursor: pointer;
        transition: color .15s, transform .15s;
    }
    .review-star.on{
        color: #f59e0b;
    }
    .review-star:hover{
        transform: scale(1.1);
    }
    .review-star-text{
        margin-left: 8px;
        font-size: 13px;
        color: #8a5a00;
    }
    .review-count{
        margin-top: 4px;
        text-align: right;
        font-size: 12px;
        color: #9aa5b1;
    }
    .order-dialog-btn.review-submit{
        background: #2d8cf0;
    }
    .order-dialog-btn.review-submit.disabled{
        background: #a9cdf6;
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
        .order-pending-tip,
        .order-ship-tip,
        .order-return-pending-tip,
        .order-done-tip,
        .order-return-tip,
        .order-policy-bar{
            margin-left: 16px;
            margin-right: 16px;
        }
        .order-contact-line{
            padding-left: 16px;
            padding-right: 16px;
            flex-wrap: wrap;
            gap: 8px;
        }
        .order-contact-hint{
            flex: 1 1 100%;
            text-align: right;
        }
        .order-head{
            flex-wrap: wrap;
            gap: 8px;
        }
        .order-head-left{
            flex-wrap: wrap;
            row-gap: 6px;
            min-width: 0;
        }
        .order-time{
            margin-left: 0;
            flex: 1 1 100%;
        }
        .order-status{
            flex: none;
            white-space: nowrap;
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

    /* ================= 订单体验增强 ================= */
    .orders-confirm-banner{
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 16px 32px 0;
        padding: 11px 16px;
        font-size: 13px;
        color: #1f6fd0;
        background: linear-gradient(90deg, #eef6ff 0%, #f7fbff 100%);
        border: 1px solid #cfe4fd;
        border-radius: 8px;
    }
    .orders-confirm-icon{ font-size: 15px; }
    .orders-confirm-banner b{
        margin: 0 2px;
        font-size: 15px;
        color: #e4393c;
    }
    /* 物流时间线 */
    .order-timeline{
        display: flex;
        margin: 14px 32px 0;
        padding: 14px 10px 12px;
        background: #fafbfd;
        border: 1px solid #eef1f5;
        border-radius: 10px;
        overflow-x: auto;
    }
    .tl-step{
        position: relative;
        flex: 1;
        min-width: 104px;
        padding: 0 6px;
        text-align: center;
    }
    .tl-step::before{
        content: '';
        position: absolute;
        left: -50%;
        top: 6px;
        width: 100%;
        height: 2px;
        background: #e5eaf1;
    }
    .tl-step:first-child::before{ display: none; }
    .tl-dot{
        position: relative;
        z-index: 1;
        display: block;
        width: 14px;
        height: 14px;
        margin: 0 auto 8px;
        background: #fff;
        border: 2px solid #cfd8e3;
        border-radius: 50%;
        box-sizing: border-box;
    }
    .tl-step.done .tl-dot{
        background: #14a074;
        border-color: #14a074;
    }
    .tl-step.done::before{ background: #a8e0cb; }
    .tl-step.active .tl-dot{
        background: #2d8cf0;
        border-color: #2d8cf0;
        box-shadow: 0 0 0 4px rgba(45,140,240,.16);
    }
    .tl-step.active::before{ background: #a6d3ff; }
    .tl-text b{
        display: block;
        font-size: 12.5px;
        font-weight: 600;
        color: #9aa5b1;
    }
    .tl-step.done .tl-text b{ color: #0f8a4d; }
    .tl-step.active .tl-text b{ color: #2d8cf0; }
    .tl-text small{
        display: block;
        margin-top: 2px;
        font-size: 11px;
        line-height: 1.5;
        color: #a8b2bd;
        word-break: break-all;
    }
    /* 退货审核进度 */
    .return-flow{
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin: 12px 32px 0;
        padding: 10px;
        background: #fafbfd;
        border: 1px solid #eef1f5;
        border-radius: 10px;
    }
    .rf-step{
        flex: 1;
        min-width: 170px;
        display: flex;
        align-items: flex-start;
        gap: 8px;
        padding: 8px 10px;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 8px;
    }
    .rf-index{
        flex: none;
        width: 22px;
        height: 22px;
        line-height: 22px;
        text-align: center;
        font-size: 12px;
        font-weight: 700;
        color: #8b96a3;
        background: #f1f4f8;
        border-radius: 50%;
    }
    .rf-info b{
        display: block;
        font-size: 12.5px;
        font-weight: 600;
        color: #5c6b77;
    }
    .rf-info small{
        display: block;
        margin-top: 2px;
        font-size: 11.5px;
        line-height: 1.6;
        color: #9aa5b1;
        word-break: break-all;
    }
    .rf-step.done{
        background: #f4fcf8;
        border-color: #cdeedb;
    }
    .rf-step.done .rf-index{
        color: #0f8a4d;
        background: #dcf5e8;
    }
    .rf-step.done .rf-info b{ color: #0f8a4d; }
    .rf-step.active{
        background: #f5faff;
        border-color: #bcdcff;
    }
    .rf-step.active .rf-index{
        color: #fff;
        background: #2d8cf0;
    }
    .rf-step.active .rf-info b{ color: #2d8cf0; }
    .rf-step.reject{
        background: #fff7f7;
        border-color: #ffd6d4;
    }
    .rf-step.reject .rf-index{
        color: #fff;
        background: #e4393c;
    }
    .rf-step.reject .rf-info b{ color: #d92d20; }
    /* 确认收货按钮 */
    .order-actions{
        flex-wrap: wrap;
        gap: 6px 0;
    }
    .order-confirm-btn{
        margin-right: 10px;
        padding: 7px 22px;
        font-size: 13px;
        font-weight: 600;
        color: #fff;
        background: linear-gradient(135deg, #18b07d, #0f8a4d);
        border-radius: 6px;
        cursor: pointer;
        box-shadow: 0 6px 14px rgba(15,138,77,.22);
        transition: filter .16s;
    }
    .order-confirm-btn:hover{ filter: brightness(1.04); }
    .order-confirm-btn.disabled{
        opacity: .6;
        cursor: not-allowed;
    }
    .order-confirmed{
        margin-right: 10px;
        font-size: 12.5px;
        font-weight: 600;
        color: #0f8a4d;
    }
    /* 立即支付 / 取消订单按钮 */
    .order-pay-btn{
        margin-right: 10px;
        padding: 7px 24px;
        font-size: 13px;
        font-weight: 600;
        color: #fff;
        background: linear-gradient(135deg, #ff8a3d, #f2352e);
        border-radius: 6px;
        cursor: pointer;
        box-shadow: 0 6px 14px rgba(242, 53, 46, .22);
        transition: filter .16s;
    }
    .order-pay-btn:hover{ filter: brightness(1.04); }
    .order-pay-btn.disabled{
        opacity: .6;
        cursor: not-allowed;
    }
    .order-cancel-btn{
        margin-right: 10px;
        padding: 7px 20px;
        font-size: 13px;
        color: #5c6b77;
        background: #fff;
        border: 1px solid #cfd6de;
        border-radius: 6px;
        cursor: pointer;
        transition: all .18s;
    }
    .order-cancel-btn:hover{
        color: #f2352e;
        border-color: #f2352e;
    }
    .order-dialog.cancel-dialog{
        max-width: 460px;
    }
    .cancel-confirm-btn{
        background: #f2352e !important;
        border-color: #f2352e !important;
    }
    /* 评价晒图 */
    .order-item-review{
        width: 132px;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 4px;
        text-align: right;
        font-size: 12px;
    }
    .order-review-imgs{
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 4px;
    }
    .order-review-imgs img{
        width: 32px;
        height: 32px;
        object-fit: cover;
        border: 1px solid #eef1f5;
        border-radius: 4px;
        background: #fafbfc;
    }
    .order-dialog-optional{
        margin-left: 4px;
        font-size: 11px;
        font-weight: 400;
        color: #9aa5b1;
    }
    .review-upload{
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }
    .review-upload-item{
        position: relative;
        width: 66px;
        height: 66px;
        border-radius: 8px;
        overflow: hidden;
        border: 1px solid #eef1f5;
    }
    .review-upload-item img{
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
    }
    .review-upload-del{
        position: absolute;
        right: 2px;
        top: 2px;
        width: 18px;
        height: 18px;
        line-height: 16px;
        padding: 0;
        font-size: 10px;
        color: #fff;
        background: rgba(17,24,39,.62);
        border: none;
        border-radius: 50%;
        cursor: pointer;
    }
    .review-upload-del:hover{ background: #e4393c; }
    .review-upload-add{
        display: flex;
        align-items: center;
        justify-content: center;
        width: 66px;
        height: 66px;
        font-size: 11px;
        line-height: 1.4;
        text-align: center;
        color: #8b96a3;
        background: #fafbfd;
        border: 1.5px dashed #d5dde6;
        border-radius: 8px;
        cursor: pointer;
        box-sizing: border-box;
        transition: border-color .16s, color .16s;
    }
    .review-upload-add:hover{
        color: #2d8cf0;
        border-color: #9ecbff;
    }
    .review-upload-add.disabled{
        opacity: .6;
        cursor: not-allowed;
    }
    .review-upload-add input{
        display: none;
    }
    .review-upload-tip{
        margin-top: 6px;
        font-size: 11.5px;
        color: #a8b2bd;
    }
    @media (max-width: 640px){
        .orders-confirm-banner{
            margin-left: 16px;
            margin-right: 16px;
        }
        .order-timeline,
        .return-flow{
            margin-left: 16px;
            margin-right: 16px;
        }
        .order-timeline{ padding: 12px 4px 10px; }
        .tl-step{
            min-width: 0;
            padding: 0 2px;
        }
        .tl-text b{ font-size: 12px; }
        .tl-text small{ font-size: 10.5px; }
        .rf-step{ min-width: 100%; }
        .order-confirm-btn{ margin-bottom: 6px; }
        .order-item-review{ width: 96px; }
    }
</style>
