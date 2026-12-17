<template>
    <div class="chat-mask" v-if="visible" @click.self="close">
        <div class="chat-dialog" role="dialog" aria-label="联系卖家">
            <div class="chat-head">
                <div class="chat-head-main">
                    <div class="chat-head-avatar">店</div>
                    <div class="chat-head-text">
                        <b>联系卖家<template v-if="conv && conv.shopName"> · {{ conv.shopName }}</template></b>
                        <small v-if="conv">
                            <span class="chat-topic-tag" :class="{ order: conv.topic === 'order' }">
                                {{ conv.topic === 'order' ? '订单售后咨询' : '购买前咨询' }}
                            </span>
                            <span class="chat-online">在线留言 · 卖家回复后在此查看</span>
                        </small>
                        <small v-else>向卖家咨询商品与售后问题</small>
                    </div>
                </div>
                <button type="button" class="chat-close" title="关闭" @click="close">✕</button>
            </div>

            <!-- 关联的订单 / 商品上下文 -->
            <div class="chat-ctx" v-if="conv && (conv.product || conv.order)">
                <div class="chat-ctx-product" v-if="conv.product">
                    <img v-if="conv.product.image" :src="conv.product.image" :alt="conv.product.name">
                    <div class="chat-ctx-info">
                        <b>{{ conv.product.name }}</b>
                        <div class="chat-ctx-tags">
                            <span class="chat-policy" :class="conv.product.returnPolicy === 'seven_days' ? 'seven' : 'review'">
                                {{ conv.product.returnPolicy === 'seven_days' ? '✓ 7 天无理由退货' : '退货需商家同意' }}
                            </span>
                            <span class="chat-ctx-price" v-if="conv.product.cost != null">¥{{ money(conv.product.cost) }}</span>
                        </div>
                    </div>
                    <router-link v-if="conv.productId" :to="'/product/' + conv.productId"
                                 class="chat-ctx-link" @click.native="close">查看商品 →</router-link>
                </div>
                <div class="chat-ctx-order" v-if="conv.order">
                    <span>订单号 <b>{{ conv.order.orderNo }}</b></span>
                    <span class="chat-order-status">{{ statusText(conv.order.status) }}</span>
                    <span class="chat-order-pay">实付 ¥{{ money(conv.order.payAmount) }}</span>
                    <router-link to="/orders" class="chat-ctx-link" @click.native="close">我的订单 →</router-link>
                </div>
            </div>
            <div class="chat-ctx chat-ctx-policy" v-else-if="conv && conv.topic === 'order'">
                <span>订单售后咨询：发货、物流、退换货等问题都可以直接留言给卖家</span>
            </div>

            <div class="chat-body">
                <div class="chat-loading-box" v-if="loading && !conv">会话创建中…</div>
                <div class="chat-loading-box error" v-else-if="error && !conv">
                    <p>{{ error }}</p>
                    <button type="button" class="chat-retry" @click="open">重试</button>
                </div>
                <chat-panel v-else-if="conv"
                            :conversation-id="conv.id"
                            :role="'buyer'"
                            :initial-messages="messages"
                            :quick-replies="quickReplies"
                            @update="onUpdate" />
            </div>
        </div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../api';
    import ChatPanel from './chat-panel.vue';
    import util from '../util';

    const PRODUCT_QUICK = [
        '有现货吗？大概多久发货？',
        '这款支持七天无理由退货吗？',
        '现在下单有什么优惠券可以用？',
        '能简单介绍一下这款的卖点吗？'
    ];
    const ORDER_QUICK = [
        '我的订单大概什么时候发货？',
        '物流信息怎么还没更新？',
        '我想申请退货，需要怎么操作？',
        '收到商品了，有些使用问题想请教'
    ];

    export default {
        name: 'chat-dialog',
        components: { ChatPanel },
        props: {
            visible: { type: Boolean, default: false },
            conversationId: { type: [Number, String], default: 0 },
            productId: { type: [Number, String], default: 0 },
            orderId: { type: [Number, String], default: 0 }
        },
        data(){
            return {
                loading: false,
                error: '',
                conv: null,
                messages: []
            }
        },
        computed: {
            quickReplies(){
                if(this.conv) return this.conv.topic === 'order' ? ORDER_QUICK : PRODUCT_QUICK;
                return this.orderId ? ORDER_QUICK : PRODUCT_QUICK;
            }
        },
        watch: {
            visible(val){
                if(val){
                    document.addEventListener('keydown', this.onEsc);
                    this.open();
                }else{
                    document.removeEventListener('keydown', this.onEsc);
                }
            },
            conversationId(){
                if(this.visible) this.open();
            },
            productId(){
                if(this.visible && !this.conversationId) this.open();
            },
            orderId(){
                if(this.visible && !this.conversationId) this.open();
            }
        },
        beforeDestroy(){
            document.removeEventListener('keydown', this.onEsc);
        },
        methods: {
            money(n){
                return util.money(n);
            },
            close(){
                if(this.sendingClose) return;
                document.removeEventListener('keydown', this.onEsc);
                this.$emit('close');
            },
            onEsc(e){
                if(e.key === 'Escape') this.close();
            },
            statusText(status){
                if(status === 'pending_payment') return '待付款';
                if(status === 'pending') return '待发货';
                if(status === 'shipping') return '待收货';
                if(status === 'completed') return '已完成';
                if(status === 'cancelled') return '已取消';
                if(status === 'return_pending') return '退货审核中';
                if(status === 'returned') return '已退货';
                return status || '';
            },
            open(){
                this.loading = true;
                this.error = '';
                this.conv = null;
                this.messages = [];
                const cid = Number(this.conversationId) || 0;
                const request = cid
                    ? api('/api/conversations/' + cid)
                    : api('/api/conversations', {
                        method: 'POST',
                        body: JSON.stringify({
                            productId: Number(this.productId) || undefined,
                            orderId: Number(this.orderId) || undefined
                        })
                    });
                request.then(result => {
                    this.loading = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.error = result.data.message || '会话打开失败，请稍后重试';
                        return;
                    }
                    this.conv = result.data.conversation || null;
                    this.messages = result.data.messages || [];
                    window.dispatchEvent(new CustomEvent('wb-msg-updated'));
                }).catch(() => {
                    this.loading = false;
                    this.error = '网络异常，请确认后端服务已启动';
                });
            },
            onUpdate(conv){
                if(conv) this.conv = conv;
            }
        }
    }
</script>

<style scoped>
    .chat-mask{
        position: fixed;
        inset: 0;
        z-index: 300;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        background: rgba(15, 23, 35, .48);
        backdrop-filter: blur(2px);
    }
    .chat-dialog{
        width: 560px;
        max-width: 100%;
        height: 640px;
        max-height: 88vh;
        display: flex;
        flex-direction: column;
        background: #fff;
        border-radius: 18px;
        overflow: hidden;
        box-shadow: 0 24px 60px rgba(15, 23, 35, .28);
    }
    .chat-head{
        flex: none;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 16px;
        background: linear-gradient(135deg, #f4f9ff 0%, #fff 70%);
        border-bottom: 1px solid #eef1f5;
    }
    .chat-head-main{
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
    }
    .chat-head-avatar{
        flex: none;
        width: 38px;
        height: 38px;
        line-height: 38px;
        text-align: center;
        font-size: 14px;
        font-weight: 700;
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0, #1f73d6);
        border-radius: 12px;
    }
    .chat-head-text{
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
    }
    .chat-head-text b{
        font-size: 14.5px;
        color: #1f2a37;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .chat-head-text small{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        font-size: 11.5px;
        color: #8b96a3;
    }
    .chat-topic-tag{
        padding: 1px 7px;
        font-size: 11px;
        color: #2d8cf0;
        background: #eaf4ff;
        border: 1px solid #d4e8ff;
        border-radius: 999px;
    }
    .chat-topic-tag.order{
        color: #c85a12;
        background: #fff4e8;
        border-color: #ffdcb8;
    }
    .chat-online{
        color: #14a074;
    }
    .chat-close{
        flex: none;
        width: 30px;
        height: 30px;
        line-height: 28px;
        font-size: 14px;
        color: #8b96a3;
        background: #fff;
        border: 1px solid #e6ebf2;
        border-radius: 50%;
        cursor: pointer;
        transition: all .16s;
    }
    .chat-close:hover{
        color: #1f2a37;
        border-color: #c9d3df;
        background: #f7f9fc;
    }
    .chat-ctx{
        flex: none;
        padding: 10px 16px;
        background: #fff;
        border-bottom: 1px solid #eef1f5;
        font-size: 12.5px;
        color: #5c6875;
    }
    .chat-ctx-product{
        display: flex;
        align-items: center;
        gap: 10px;
    }
    .chat-ctx-product img{
        flex: none;
        width: 44px;
        height: 44px;
        object-fit: contain;
        background: #f7f9fc;
        border: 1px solid #eef1f5;
        border-radius: 10px;
    }
    .chat-ctx-info{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .chat-ctx-info b{
        font-size: 13px;
        color: #1f2a37;
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .chat-ctx-tags{
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
    }
    .chat-policy{
        padding: 1px 7px;
        font-size: 11px;
        border-radius: 999px;
        border: 1px solid transparent;
    }
    .chat-policy.seven{
        color: #0f8a4d;
        background: #eefaf2;
        border-color: #cdeedb;
    }
    .chat-policy.review{
        color: #b25a08;
        background: #fff6e8;
        border-color: #ffe2bf;
    }
    .chat-ctx-price{
        font-size: 12.5px;
        font-weight: 600;
        color: #e4393c;
    }
    .chat-ctx-link{
        flex: none;
        font-size: 12px;
        color: #2d8cf0;
        white-space: nowrap;
    }
    .chat-ctx-link:hover{
        text-decoration: underline;
    }
    .chat-ctx-order{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px dashed #eef1f5;
    }
    .chat-ctx-order b{
        color: #1f2a37;
    }
    .chat-order-status{
        padding: 1px 7px;
        font-size: 11px;
        color: #2d8cf0;
        background: #eaf4ff;
        border-radius: 999px;
    }
    .chat-order-pay{
        color: #e4393c;
        font-weight: 600;
    }
    .chat-ctx-order .chat-ctx-link{
        margin-left: auto;
    }
    .chat-ctx-policy{
        color: #8b96a3;
        background: #fafbfd;
    }
    .chat-body{
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }
    .chat-loading-box{
        margin: auto;
        padding: 30px 20px;
        font-size: 13.5px;
        color: #8b96a3;
        text-align: center;
        display: flex;
        flex-direction: column;
        gap: 10px;
        align-items: center;
    }
    .chat-loading-box.error p{
        color: #d93025;
        margin: 0;
    }
    .chat-retry{
        padding: 6px 16px;
        font-size: 13px;
        color: #2d8cf0;
        background: #f2f7ff;
        border: 1px solid #d4e8ff;
        border-radius: 8px;
        cursor: pointer;
    }
    .chat-retry:hover{
        background: #e6f1ff;
    }
    @media (max-width: 560px){
        .chat-mask{ padding: 10px; align-items: flex-end; }
        .chat-dialog{
            width: 100%;
            height: 86vh;
            max-height: 86vh;
            border-radius: 18px 18px 12px 12px;
        }
        .chat-head{ padding: 12px 12px; }
        .chat-ctx{ padding: 9px 12px; }
        .chat-ctx-link{ display: none; }
        .chat-ctx-order .chat-ctx-link{ display: inline; }
        .chat-head-text small{ font-size: 11px; }
    }
</style>
