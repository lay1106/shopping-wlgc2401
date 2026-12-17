<template>
    <div class="seller-page sm-page">
        <div class="page-head">
            <div>
                <h1>消息中心</h1>
                <p>{{ shopName || '我的店铺' }} · 买家购买前的商品咨询、购买后的订单与售后留言都会汇总到这里，回复后买家即可在对话框看到</p>
            </div>
            <div class="btn ghost" @click="fetchConversations(false)">刷新会话</div>
        </div>

        <div class="page-tip" v-if="pageTip">{{ pageTip }}</div>

        <div class="sm-layout" :class="{ 'has-active': !!activeId }">
            <!-- 会话列表 -->
            <aside class="sm-list-panel">
                <div class="sm-list-head">
                    <span>全部会话 <b>{{ conversations.length }}</b></span>
                    <span class="sm-unread-total" v-if="unreadTotal > 0">{{ unreadTotal }} 条未读</span>
                    <span class="sm-unread-total clear" v-else>已全部查看</span>
                </div>
                <div class="sm-list-body">
                    <div class="sm-list-loading" v-if="loading">会话加载中…</div>
                    <div class="sm-list-empty" v-else-if="!conversations.length">
                        <div>💬</div>
                        <b>还没有买家咨询</b>
                        <span>买家在商品详情页或订单页联系您后，会话会出现在这里</span>
                    </div>
                    <div class="sm-conv" v-for="c in conversations" :key="c.id"
                         :class="{ on: activeId === c.id, unread: c.unread > 0 }"
                         @click="selectConv(c)">
                        <span class="sm-avatar">{{ (c.buyer || '买').slice(0, 1).toUpperCase() }}</span>
                        <div class="sm-conv-main">
                            <div class="sm-conv-top">
                                <b>{{ c.buyer }}</b>
                                <span class="sm-time">{{ formatTime(c.updatedAt) }}</span>
                            </div>
                            <div class="sm-conv-title">
                                <span class="sm-topic" :class="{ order: c.topic === 'order' }">
                                    {{ c.topic === 'order' ? '订单售后' : '购买前咨询' }}
                                </span>
                                <span class="sm-conv-name">{{ c.title }}</span>
                            </div>
                            <div class="sm-conv-last" v-if="c.lastMessage">
                                <template v-if="c.lastMessage.role === 'seller'">我：</template>{{ c.lastMessage.content }}
                            </div>
                            <div class="sm-conv-last muted" v-else>暂无消息</div>
                        </div>
                        <span class="sm-unread" v-if="c.unread > 0">{{ c.unread > 99 ? '99+' : c.unread }}</span>
                    </div>
                </div>
            </aside>

            <!-- 聊天窗口 -->
            <section class="sm-chat-panel">
                <template v-if="activeConv">
                    <div class="sm-chat-head">
                        <button type="button" class="sm-back" @click="closeActive">← 会话列表</button>
                        <div class="sm-chat-title">
                            <b>{{ activeConv.buyer }}</b>
                            <span class="sm-topic" :class="{ order: activeConv.topic === 'order' }">
                                {{ activeConv.topic === 'order' ? '订单售后咨询' : '购买前咨询' }}
                            </span>
                        </div>
                        <router-link v-if="activeConv.productId" :to="'/product/' + activeConv.productId"
                                     class="sm-view-link">查看商品 →</router-link>
                    </div>
                    <div class="sm-chat-ctx">
                        <template v-if="activeConv.product">
                            <img v-if="activeConv.product.image" :src="activeConv.product.image" :alt="activeConv.product.name">
                            <div class="sm-ctx-info">
                                <b>{{ activeConv.product.name }}</b>
                                <div class="sm-ctx-tags">
                                    <span class="sm-policy" :class="activeConv.product.returnPolicy === 'seven_days' ? 'seven' : 'review'">
                                        {{ activeConv.product.returnPolicy === 'seven_days' ? '✓ 7 天无理由退货' : '退货需商家同意' }}
                                    </span>
                                    <span class="sm-ctx-price" v-if="activeConv.product.cost != null">¥{{ money(activeConv.product.cost) }}</span>
                                </div>
                            </div>
                        </template>
                        <span v-else class="sm-ctx-plain">买家咨询的商品已不存在，仅保留历史会话</span>
                        <template v-if="activeConv.order">
                            <span class="sm-ctx-order">
                                订单号 {{ activeConv.order.orderNo }} · {{ statusText(activeConv.order.status) }} · 实付 ¥{{ money(activeConv.order.payAmount) }}
                            </span>
                        </template>
                    </div>
                    <chat-panel :conversation-id="activeConv.id"
                                role="seller"
                                :initial-messages="activeMessages"
                                :quick-replies="quickReplies"
                                @update="onPanelUpdate" />
                </template>
                <div class="sm-chat-empty" v-else>
                    <div class="sm-chat-empty-icon">💬</div>
                    <b>选择左侧会话开始回复</b>
                    <span>可以回答商品咨询、告知发货与物流情况，或说明退货审核进度</span>
                </div>
            </section>
        </div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../../api';
    import ChatPanel from '../../components/chat-panel.vue';
    import util from '../../util';

    const SELLER_QUICK = [
        '您好，商品有现货，下单后 24 小时内发货～',
        '这款支持七天无理由退货，签收 7 天内可直接申请',
        '这款需要与商家确认后退货，请说明一下具体原因～',
        '已收到您的留言，稍后为您处理～'
    ];

    export default {
        name: 'seller-messages',
        components: { ChatPanel },
        data(){
            return {
                loading: true,
                conversations: [],
                activeId: 0,
                activeConv: null,
                activeMessages: [],
                pageTip: '',
                timer: null,
                quickReplies: SELLER_QUICK
            }
        },
        computed: {
            shopName(){
                return this.$store.state.shopName || '';
            },
            unreadTotal(){
                return this.conversations.reduce((sum, c) => sum + (Number(c.unread) || 0), 0);
            }
        },
        created(){
            this.fetchConversations(false);
            this.timer = setInterval(() => {
                if(document.hidden) return;
                this.fetchConversations(true);
            }, 5000);
        },
        mounted(){
            window.addEventListener('wb-msg-updated', this.refreshUnread);
        },
        beforeDestroy(){
            if(this.timer) clearInterval(this.timer);
            window.removeEventListener('wb-msg-updated', this.refreshUnread);
        },
        methods: {
            money(n){
                return util.money(n);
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
            formatTime(raw){
                const str = String(raw || '');
                if(!str) return '';
                const m = str.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
                if(!m) return str;
                const d = new Date();
                const pad = n => (n < 10 ? '0' + n : '' + n);
                const today = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
                return (m[1] + '-' + m[2] + '-' + m[3] === today)
                    ? (m[4] + ':' + m[5])
                    : (m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5]);
            },
            fetchConversations(silent){
                api('/api/conversations').then(result => {
                    this.loading = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        if(!silent) this.pageTip = result.data.message || '会话列表加载失败';
                        return;
                    }
                    const list = result.data.conversations || [];
                    this.conversations = list;
                    this.$store.commit('setMsgUnread', result.data.unread || 0);
                    const active = this.activeId ? list.find(c => c.id === this.activeId) : null;
                    if(active){
                        this.activeConv = Object.assign({}, this.activeConv || {}, active);
                    }
                    // 首次进入桌面端自动打开第一条会话，减少一次点击
                    if(!silent && !this.activeId && list.length && window.innerWidth > 820){
                        this.selectConv(list[0]);
                    }
                }).catch(() => {
                    this.loading = false;
                    if(!silent) this.pageTip = '网络异常，请确认后端服务已启动';
                });
            },
            refreshUnread(){
                // 在聊天窗口内已读/发送后，同步刷新列表与顶部红点
                if(!this.activeId) return;
            },
            selectConv(c){
                this.activeId = c.id;
                this.activeConv = c;
                this.activeMessages = [];
                this.pageTip = '';
                if(c.unread > 0) c.unread = 0;
                this.$store.commit('setMsgUnread', this.unreadTotal);
            },
            closeActive(){
                this.activeId = 0;
                this.activeConv = null;
                this.activeMessages = [];
            },
            onPanelUpdate(conv){
                if(!conv) return;
                this.activeConv = conv;
                const item = this.conversations.find(c => c.id === conv.id);
                if(item){
                    item.lastMessage = conv.lastMessage;
                    item.updatedAt = conv.updatedAt;
                    item.unread = conv.unread;
                    item.messageCount = conv.messageCount;
                }
            }
        }
    }
</script>

<style scoped>
    .sm-page{
        max-width: 1240px;
        margin: 24px;
        padding-bottom: 24px;
    }
    .sm-layout{
        display: flex;
        gap: 16px;
        height: calc(100vh - 246px);
        min-height: 520px;
        max-height: 780px;
    }
    .sm-list-panel{
        flex: none;
        width: 330px;
        display: flex;
        flex-direction: column;
        min-height: 0;
        background: #fff;
        border: 1px solid #e6ebf2;
        border-radius: 14px;
        overflow: hidden;
    }
    .sm-list-head{
        flex: none;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 13px 15px;
        font-size: 13px;
        color: #4a5565;
        border-bottom: 1px solid #eef1f5;
        background: #fafbfd;
    }
    .sm-list-head b{
        color: #1f2a37;
    }
    .sm-unread-total{
        font-size: 11.5px;
        padding: 2px 8px;
        color: #fff;
        background: #f5622b;
        border-radius: 999px;
    }
    .sm-unread-total.clear{
        color: #0f8a4d;
        background: #eefaf2;
    }
    .sm-list-body{
        flex: 1;
        min-height: 0;
        overflow-y: auto;
    }
    .sm-list-loading,
    .sm-list-empty{
        padding: 40px 18px;
        text-align: center;
        font-size: 13px;
        color: #8b96a3;
        display: flex;
        flex-direction: column;
        gap: 6px;
        align-items: center;
    }
    .sm-list-empty div{
        font-size: 28px;
    }
    .sm-list-empty b{
        font-size: 13.5px;
        color: #1f2a37;
    }
    .sm-list-empty span{
        font-size: 12px;
        line-height: 1.6;
        color: #9aa5b1;
    }
    .sm-conv{
        position: relative;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px 13px;
        border-bottom: 1px solid #f1f4f8;
        cursor: pointer;
        transition: background .15s;
    }
    .sm-conv:hover{
        background: #f7faff;
    }
    .sm-conv.on{
        background: #eef6ff;
    }
    .sm-conv.unread{
        background: #fffaf6;
    }
    .sm-conv.unread.on{
        background: #eef6ff;
    }
    .sm-avatar{
        flex: none;
        width: 34px;
        height: 34px;
        line-height: 34px;
        text-align: center;
        font-size: 13px;
        font-weight: 700;
        color: #fff;
        background: linear-gradient(135deg, #8fb8ef, #5f97e0);
        border-radius: 10px;
    }
    .sm-conv-main{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
    }
    .sm-conv-top{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
    }
    .sm-conv-top b{
        font-size: 13px;
        color: #1f2a37;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .sm-time{
        flex: none;
        font-size: 11px;
        color: #9aa5b1;
    }
    .sm-conv-title{
        display: flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
    }
    .sm-topic{
        flex: none;
        padding: 1px 6px;
        font-size: 10.5px;
        color: #2d8cf0;
        background: #eaf4ff;
        border-radius: 999px;
    }
    .sm-topic.order{
        color: #c85a12;
        background: #fff4e8;
    }
    .sm-conv-name{
        font-size: 12px;
        color: #5c6875;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .sm-conv-last{
        font-size: 12px;
        color: #7d8894;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .sm-conv-last.muted{
        color: #b3bcc7;
    }
    .sm-unread{
        flex: none;
        min-width: 18px;
        height: 18px;
        line-height: 18px;
        padding: 0 5px;
        box-sizing: border-box;
        text-align: center;
        font-size: 11px;
        font-weight: 600;
        color: #fff;
        background: #f5622b;
        border-radius: 999px;
        margin-top: 2px;
    }
    .sm-chat-panel{
        flex: 1;
        min-width: 0;
        min-height: 0;
        display: flex;
        flex-direction: column;
        background: #fff;
        border: 1px solid #e6ebf2;
        border-radius: 14px;
        overflow: hidden;
    }
    .sm-chat-head{
        flex: none;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 11px 15px;
        border-bottom: 1px solid #eef1f5;
        background: #fafbfd;
    }
    .sm-back{
        display: none;
        flex: none;
        padding: 4px 8px;
        font-size: 12px;
        color: #2d8cf0;
        background: #eef6ff;
        border: 1px solid #d4e8ff;
        border-radius: 7px;
        cursor: pointer;
    }
    .sm-chat-title{
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
    }
    .sm-chat-title b{
        font-size: 14px;
        color: #1f2a37;
    }
    .sm-view-link{
        margin-left: auto;
        flex: none;
        font-size: 12.5px;
        color: #2d8cf0;
    }
    .sm-view-link:hover{
        text-decoration: underline;
    }
    .sm-chat-ctx{
        flex: none;
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        padding: 9px 15px;
        border-bottom: 1px solid #eef1f5;
        background: #fff;
        font-size: 12px;
        color: #5c6875;
    }
    .sm-chat-ctx img{
        width: 40px;
        height: 40px;
        object-fit: contain;
        background: #f7f9fc;
        border: 1px solid #eef1f5;
        border-radius: 9px;
    }
    .sm-ctx-info{
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
    }
    .sm-ctx-info b{
        font-size: 12.5px;
        color: #1f2a37;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 360px;
    }
    .sm-ctx-tags{
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .sm-policy{
        padding: 1px 6px;
        font-size: 10.5px;
        border-radius: 999px;
    }
    .sm-policy.seven{
        color: #0f8a4d;
        background: #eefaf2;
        border: 1px solid #cdeedb;
    }
    .sm-policy.review{
        color: #b25a08;
        background: #fff6e8;
        border: 1px solid #ffe2bf;
    }
    .sm-ctx-price{
        font-weight: 600;
        color: #e4393c;
    }
    .sm-ctx-order{
        margin-left: auto;
        padding: 3px 9px;
        font-size: 11.5px;
        color: #5c6875;
        background: #f5f8fc;
        border: 1px solid #e6ebf2;
        border-radius: 999px;
    }
    .sm-ctx-plain{
        color: #8b96a3;
    }
    .sm-chat-empty{
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 7px;
        padding: 40px 20px;
        text-align: center;
        background: #fafbfd;
        color: #8b96a3;
    }
    .sm-chat-empty-icon{
        font-size: 34px;
        line-height: 1;
    }
    .sm-chat-empty b{
        font-size: 14px;
        color: #1f2a37;
    }
    .sm-chat-empty span{
        font-size: 12.5px;
        max-width: 320px;
        line-height: 1.6;
    }
    @media (max-width: 820px){
        .sm-page{
            margin: 12px;
            padding-bottom: 16px;
        }
        .sm-layout{
            height: auto;
            min-height: 0;
            max-height: none;
            flex-direction: column;
        }
        .sm-list-panel{
            width: 100%;
            height: 56vh;
            min-height: 320px;
        }
        .sm-chat-panel{
            display: none;
        }
        .sm-layout.has-active .sm-list-panel{
            display: none;
        }
        .sm-layout.has-active .sm-chat-panel{
            display: flex;
            height: 72vh;
            min-height: 460px;
        }
        .sm-back{
            display: inline-block;
        }
        .sm-ctx-info b{ max-width: 180px; }
        .sm-ctx-order{ margin-left: 0; }
        .sm-view-link{ display: none; }
    }
</style>
