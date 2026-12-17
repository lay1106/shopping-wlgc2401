<template>
    <div class="msg-page">
        <div class="msg-head">
            <div>
                <router-link to="/mine" class="msg-back">← 返回个人中心</router-link>
                <h1>我的咨询</h1>
                <p>购买前可以咨询商品细节与优惠，购买后可以联系卖家处理发货、物流与退货售后</p>
            </div>
            <div class="msg-head-ops">
                <router-link to="/list" class="msg-btn primary">继续逛逛 →</router-link>
            </div>
        </div>

        <div class="msg-tips">
            <div class="msg-tip-item">
                <span class="msg-tip-icon">🛍️</span>
                <div>
                    <b>购买前咨询</b>
                    <small>在商品详情页点击「咨询卖家」，问清楚库存、优惠和售后政策再下单</small>
                </div>
            </div>
            <div class="msg-tip-item">
                <span class="msg-tip-icon">📦</span>
                <div>
                    <b>购买后售后</b>
                    <small>在订单页点击「联系卖家」，发货、物流、退货问题都能直接留言</small>
                </div>
            </div>
        </div>

        <div class="msg-loading" v-if="!loaded">
            <div class="msg-skeleton" v-for="n in 3" :key="n">
                <div class="msk-block"></div>
                <div class="msk-lines">
                    <div class="msk-line w60"></div>
                    <div class="msk-line w80"></div>
                    <div class="msk-line w40"></div>
                </div>
            </div>
        </div>

        <div class="msg-grid" v-else-if="conversations.length">
            <div class="msg-card" v-for="c in conversations" :key="c.id"
                 :class="{ unread: c.unread > 0 }" @click="openChat(c)">
                <div class="msg-card-top">
                    <span class="msg-topic" :class="{ order: c.topic === 'order' }">
                        {{ c.topic === 'order' ? '订单售后咨询' : '购买前咨询' }}
                    </span>
                    <span class="msg-time">{{ formatTime(c.updatedAt) }}</span>
                </div>
                <div class="msg-card-main">
                    <img v-if="c.product && c.product.image" :src="c.product.image"
                         class="msg-thumb" :alt="c.product.name">
                    <div class="msg-thumb-fallback" v-else>📦</div>
                    <div class="msg-main">
                        <b>{{ c.title }}</b>
                        <span class="msg-shop">{{ c.shopName }}</span>
                        <p class="msg-last" v-if="c.lastMessage">
                            <span class="msg-last-role">{{ c.lastMessage.role === 'buyer' ? '我' : '卖家' }}：</span>{{ c.lastMessage.content }}
                        </p>
                        <p class="msg-last muted" v-else>还没有聊天记录，点击打开对话框给卖家留言</p>
                    </div>
                    <span class="msg-unread" v-if="c.unread > 0">{{ c.unread > 99 ? '99+' : c.unread }}</span>
                </div>
                <div class="msg-card-foot">
                    <span v-if="c.order">订单号 {{ c.order.orderNo }}</span>
                    <span v-if="c.product" class="msg-policy"
                          :class="c.product.returnPolicy === 'seven_days' ? 'seven' : 'review'">
                        {{ c.product.returnPolicy === 'seven_days' ? '7 天无理由退货' : '退货需商家同意' }}
                    </span>
                    <span class="msg-open">打开对话框 →</span>
                </div>
            </div>
        </div>

        <div class="msg-empty" v-else>
            <div class="msg-empty-icon">💬</div>
            <b>还没有咨询记录</b>
            <span>对商品有疑问？去商品详情页点「咨询卖家」，购买后也可以在订单页联系卖家</span>
            <router-link to="/list" class="msg-btn primary">去挑商品</router-link>
        </div>

        <chat-dialog :visible="showChat"
                     :conversation-id="activeConvId"
                     @close="closeChat" />
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../api';
    import ChatDialog from '../components/chat-dialog.vue';

    export default {
        name: 'buyer-messages',
        components: { ChatDialog },
        data(){
            return {
                loaded: false,
                conversations: [],
                showChat: false,
                activeConvId: 0,
                timer: null,
                pageTip: ''
            }
        },
        created(){
            this.fetchConversations(false);
            this.timer = setInterval(() => {
                if(document.hidden || this.showChat) return;
                this.fetchConversations(true);
            }, 8000);
        },
        mounted(){
            window.addEventListener('wb-msg-updated', this.refreshUnread);
        },
        beforeDestroy(){
            if(this.timer) clearInterval(this.timer);
            window.removeEventListener('wb-msg-updated', this.refreshUnread);
        },
        methods: {
            fetchConversations(silent){
                api('/api/conversations').then(result => {
                    this.loaded = true;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        if(!silent) this.pageTip = result.data.message || '咨询列表加载失败';
                        return;
                    }
                    this.conversations = result.data.conversations || [];
                    this.$store.commit('setMsgUnread', result.data.unread || 0);
                }).catch(() => {
                    this.loaded = true;
                    if(!silent) this.pageTip = '网络异常，请稍后重试';
                });
            },
            refreshUnread(){
                if(!this.$store.state.msgUnread) return;
                // ChatDialog 里已读后由全局事件触发，重新拉一次列表更新未读角标
                if(!this.showChat) this.fetchConversations(true);
            },
            openChat(c){
                this.activeConvId = c.id;
                this.showChat = true;
            },
            closeChat(){
                this.showChat = false;
                this.activeConvId = 0;
                this.fetchConversations(true);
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
            }
        }
    }
</script>

<style scoped>
    .msg-page{
        max-width: 1080px;
        margin: 0 auto;
        padding: 24px 20px 56px;
    }
    .msg-head{
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 16px;
    }
    .msg-back{
        display: inline-block;
        margin-bottom: 8px;
        font-size: 13px;
        color: #8b96a3;
    }
    .msg-back:hover{ color: #2d8cf0; }
    .msg-head h1{
        font-size: 24px;
        font-weight: 700;
        color: #1f2a37;
    }
    .msg-head p{
        margin-top: 6px;
        font-size: 13px;
        color: #8b96a3;
        line-height: 1.6;
    }
    .msg-btn{
        display: inline-block;
        height: 36px;
        line-height: 34px;
        padding: 0 16px;
        font-size: 13px;
        color: #4a5565;
        background: #fff;
        border: 1px solid #dce3ec;
        border-radius: 9px;
        transition: all .16s;
    }
    .msg-btn:hover{
        color: #2d8cf0;
        border-color: #9fc8ff;
        background: #f5faff;
    }
    .msg-btn.primary{
        color: #fff;
        background: linear-gradient(135deg, #4aa3ff, #2d8cf0);
        border-color: transparent;
    }
    .msg-btn.primary:hover{
        filter: brightness(1.04);
        color: #fff;
    }
    .msg-tips{
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
        margin-bottom: 18px;
    }
    .msg-tip-item{
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px 14px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 12px;
    }
    .msg-tip-icon{
        flex: none;
        width: 34px;
        height: 34px;
        line-height: 34px;
        text-align: center;
        font-size: 17px;
        background: #f4f8ff;
        border-radius: 10px;
    }
    .msg-tip-item b{
        display: block;
        font-size: 13px;
        color: #1f2a37;
        margin-bottom: 2px;
    }
    .msg-tip-item small{
        display: block;
        font-size: 12px;
        line-height: 1.55;
        color: #8b96a3;
    }
    .msg-grid{
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
    }
    .msg-card{
        padding: 14px 16px 12px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
        cursor: pointer;
        transition: all .18s;
    }
    .msg-card:hover{
        border-color: #bcdcff;
        box-shadow: 0 8px 22px rgba(45, 140, 240, .1);
        transform: translateY(-1px);
    }
    .msg-card.unread{
        border-color: #ffd0b8;
        box-shadow: 0 6px 18px rgba(245, 98, 43, .09);
    }
    .msg-card-top{
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 10px;
    }
    .msg-topic{
        padding: 2px 8px;
        font-size: 11px;
        color: #2d8cf0;
        background: #eaf4ff;
        border: 1px solid #d4e8ff;
        border-radius: 999px;
    }
    .msg-topic.order{
        color: #c85a12;
        background: #fff4e8;
        border-color: #ffdcb8;
    }
    .msg-time{
        font-size: 11.5px;
        color: #9aa5b1;
    }
    .msg-card-main{
        display: flex;
        align-items: flex-start;
        gap: 11px;
    }
    .msg-thumb,
    .msg-thumb-fallback{
        flex: none;
        width: 52px;
        height: 52px;
        border-radius: 10px;
        background: #f7f9fc;
        border: 1px solid #eef1f5;
        object-fit: contain;
    }
    .msg-thumb-fallback{
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 22px;
    }
    .msg-main{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
    }
    .msg-main b{
        font-size: 13.5px;
        color: #1f2a37;
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .msg-shop{
        font-size: 11.5px;
        color: #8b96a3;
    }
    .msg-last{
        margin: 2px 0 0;
        font-size: 12.5px;
        line-height: 1.5;
        color: #4a5565;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
    }
    .msg-last.muted{ color: #9aa5b1; }
    .msg-last-role{ color: #2d8cf0; }
    .msg-unread{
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
    }
    .msg-card-foot{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 10px;
        padding-top: 9px;
        border-top: 1px dashed #eef1f5;
        font-size: 11.5px;
        color: #8b96a3;
    }
    .msg-policy{
        padding: 1px 7px;
        border-radius: 999px;
    }
    .msg-policy.seven{
        color: #0f8a4d;
        background: #eefaf2;
        border: 1px solid #cdeedb;
    }
    .msg-policy.review{
        color: #b25a08;
        background: #fff6e8;
        border: 1px solid #ffe2bf;
    }
    .msg-open{
        margin-left: auto;
        color: #2d8cf0;
    }
    .msg-loading{
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
    }
    .msg-skeleton{
        display: flex;
        gap: 12px;
        padding: 16px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
    }
    .msk-block{
        flex: none;
        width: 52px;
        height: 52px;
        border-radius: 10px;
        background: #eef2f7;
        animation: msg-shimmer 1.2s ease-in-out infinite;
    }
    .msk-lines{
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 8px;
        justify-content: center;
    }
    .msk-line{
        height: 10px;
        border-radius: 6px;
        background: #eef2f7;
        animation: msg-shimmer 1.2s ease-in-out infinite;
    }
    .msk-line.w60{ width: 60%; }
    .msk-line.w80{ width: 80%; }
    .msk-line.w40{ width: 40%; }
    @keyframes msg-shimmer{
        0%, 100% { opacity: 1; }
        50% { opacity: .5; }
    }
    .msg-empty{
        padding: 56px 20px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
    }
    .msg-empty-icon{
        font-size: 34px;
        line-height: 1;
    }
    .msg-empty b{
        font-size: 15px;
        color: #1f2a37;
    }
    .msg-empty span{
        font-size: 13px;
        color: #8b96a3;
        max-width: 420px;
        line-height: 1.65;
    }
    .msg-empty .msg-btn{
        margin-top: 8px;
    }
    @media (max-width: 780px){
        .msg-grid,
        .msg-loading,
        .msg-tips{
            grid-template-columns: 1fr;
        }
        .msg-page{ padding: 18px 14px 44px; }
        .msg-head h1{ font-size: 21px; }
    }
</style>
