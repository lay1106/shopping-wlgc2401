<template>
    <div class="chat-panel">
        <div class="chat-list" ref="list">
            <div class="chat-empty" v-if="!loading && !messages.length">
                <div class="chat-empty-icon">💬</div>
                <b>{{ role === 'buyer' ? '还没有聊天记录，给卖家留个言吧' : '买家还没有发来消息' }}</b>
                <span v-if="role === 'buyer'">咨询商品发货、优惠、售后政策，卖家回复后会在这里显示</span>
                <span v-else>买家发起咨询后，您可以在这里直接回复</span>
            </div>
            <div class="chat-loading" v-if="loading && !messages.length">消息加载中…</div>
            <div class="chat-msg" v-for="m in messages" :key="m.id"
                 :class="m.role === role ? 'mine' : 'other'">
                <span class="chat-avatar" :class="m.role === role ? 'me' : 'other'">
                    {{ m.role === role ? '我' : (role === 'buyer' ? '店' : '买') }}
                </span>
                <div class="chat-bubble-wrap">
                    <div class="chat-meta">
                        <span>{{ m.role === role ? '我' : (role === 'buyer' ? '卖家' : '买家') }}</span>
                        <span>·</span>
                        <span>{{ formatTime(m.createdAt) }}</span>
                    </div>
                    <div class="chat-bubble">{{ m.content }}</div>
                </div>
            </div>
            <div class="chat-sync-tip" v-if="messages.length">消息每 4 秒自动同步，可直接继续追问</div>
        </div>

        <div class="chat-quick" v-if="quickReplies.length">
            <span class="chat-quick-label">快捷提问</span>
            <div class="chat-quick-chips">
                <button type="button" class="chat-quick-chip"
                        v-for="(q, i) in quickReplies" :key="i"
                        :disabled="sending || disabled"
                        @click="sendQuick(q)">{{ q }}</button>
            </div>
        </div>

        <div class="chat-compose">
            <textarea class="chat-input"
                      rows="2"
                      maxlength="500"
                      v-model="input"
                      :placeholder="placeholder"
                      :disabled="disabled"
                      @keydown="onKeydown"
                      @input="error = ''"></textarea>
            <div class="chat-compose-foot">
                <span class="chat-count">{{ input.length }}/500</span>
                <span class="chat-error" v-if="error">{{ error }}</span>
                <button type="button" class="chat-send"
                        :class="{ disabled: !input.trim() || sending || disabled }"
                        :disabled="!input.trim() || sending || disabled"
                        @click="send">{{ sending ? '发送中…' : '发送' }}</button>
            </div>
        </div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../api';

    export default {
        name: 'chat-panel',
        props: {
            conversationId: { type: Number, required: true },
            role: { type: String, default: 'buyer' },
            initialMessages: { type: Array, default: () => [] },
            quickReplies: { type: Array, default: () => [] },
            placeholder: { type: String, default: '输入消息内容，Enter 发送、Shift+Enter 换行' },
            disabled: { type: Boolean, default: false }
        },
        data(){
            return {
                messages: [],
                input: '',
                sending: false,
                loading: true,
                error: '',
                timer: null,
                lastCount: 0
            }
        },
        watch: {
            conversationId(){
                this.resetAndLoad();
            }
        },
        mounted(){
            this.messages = (this.initialMessages || []).slice();
            this.lastCount = this.messages.length;
            this.load(true);
            this.startPolling();
            this.$nextTick(this.scrollBottom);
        },
        beforeDestroy(){
            if(this.timer) clearInterval(this.timer);
            this.timer = null;
        },
        methods: {
            resetAndLoad(){
                if(this.timer) clearInterval(this.timer);
                this.timer = null;
                this.messages = [];
                this.input = '';
                this.error = '';
                this.loading = true;
                this.lastCount = 0;
                this.load(false);
                this.startPolling();
            },
            startPolling(){
                if(this.timer) clearInterval(this.timer);
                this.timer = setInterval(() => {
                    if(document.hidden) return;
                    this.load(true);
                }, 4000);
            },
            load(silent){
                if(!this.conversationId) return;
                const cid = this.conversationId;
                api('/api/conversations/' + cid + '/messages').then(result => {
                    if(cid !== this.conversationId) return;
                    this.loading = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        if(!silent && !this.messages.length){
                            this.error = result.data.message || '消息加载失败';
                        }
                        return;
                    }
                    const list = result.data.messages || [];
                    const prevCount = this.lastCount;
                    this.messages = list;
                    this.lastCount = list.length;
                    if(result.data.conversation){
                        this.$emit('update', result.data.conversation);
                    }
                    // 有新消息时滚到底部，并通知顶部未读红点刷新
                    if(list.length !== prevCount || !silent){
                        this.$nextTick(this.scrollBottom);
                        window.dispatchEvent(new CustomEvent('wb-msg-updated'));
                    }
                }).catch(() => {
                    this.loading = false;
                    if(!silent && !this.messages.length){
                        this.error = '网络异常，消息加载失败';
                    }
                });
            },
            scrollBottom(){
                const el = this.$refs.list;
                if(!el) return;
                el.scrollTop = el.scrollHeight;
            },
            onKeydown(e){
                if(e.key === 'Enter' && !e.shiftKey && !e.isComposing){
                    e.preventDefault();
                    this.send();
                }
            },
            sendQuick(text){
                if(this.sending || this.disabled) return;
                this.input = text;
                this.error = '';
                this.send();
            },
            send(){
                if(this.sending || this.disabled) return;
                const content = String(this.input || '').trim();
                this.error = '';
                if(!content){
                    this.error = '请输入消息内容';
                    return;
                }
                if(content.length > 500){
                    this.error = '单条消息不能超过 500 字';
                    return;
                }
                this.sending = true;
                const cid = this.conversationId;
                api('/api/conversations/' + cid + '/messages', {
                    method: 'POST',
                    body: JSON.stringify({ content: content })
                }).then(result => {
                    this.sending = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.error = result.data.message || '发送失败，请稍后重试';
                        return;
                    }
                    this.input = '';
                    if(result.data.conversation) this.$emit('update', result.data.conversation);
                    const msg = result.data.messageData;
                    if(msg){
                        // 本地先追加一条，随后轮询会用服务端完整列表覆盖
                        this.messages.push(msg);
                        this.lastCount = this.messages.length;
                    }
                    this.$nextTick(this.scrollBottom);
                    this.load(true);
                    window.dispatchEvent(new CustomEvent('wb-msg-updated'));
                }).catch(() => {
                    this.sending = false;
                    this.error = '网络异常，消息未发出，请重试';
                });
            },
            formatTime(raw){
                const str = String(raw || '');
                if(!str) return '';
                // 服务端格式 YYYY-MM-DD HH:mm:ss，转成短时间显示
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
    .chat-panel{
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        background: #fff;
    }
    .chat-list{
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 16px 16px 10px;
        background: #f7f9fc;
        display: flex;
        flex-direction: column;
        gap: 12px;
    }
    .chat-empty,
    .chat-loading{
        margin: auto;
        padding: 28px 16px;
        text-align: center;
        color: #8b96a3;
        font-size: 13px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        align-items: center;
    }
    .chat-empty-icon{
        font-size: 30px;
        line-height: 1;
    }
    .chat-empty b{
        font-size: 14px;
        color: #1f2a37;
        font-weight: 600;
    }
    .chat-empty span{
        color: #9aa5b1;
        font-size: 12.5px;
        line-height: 1.6;
    }
    .chat-msg{
        display: flex;
        gap: 9px;
        align-items: flex-start;
        max-width: 88%;
    }
    .chat-msg.mine{
        align-self: flex-end;
        flex-direction: row-reverse;
    }
    .chat-avatar{
        flex: none;
        width: 30px;
        height: 30px;
        line-height: 30px;
        border-radius: 50%;
        text-align: center;
        font-size: 12px;
        font-weight: 600;
        color: #fff;
        background: #2d8cf0;
    }
    .chat-avatar.me{
        background: linear-gradient(135deg, #ff7a45, #f5622b);
    }
    .chat-avatar.other{
        background: #2d8cf0;
    }
    .chat-bubble-wrap{
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
    }
    .chat-msg.mine .chat-bubble-wrap{
        align-items: flex-end;
    }
    .chat-meta{
        display: flex;
        gap: 4px;
        font-size: 11.5px;
        color: #9aa5b1;
        padding: 0 2px;
    }
    .chat-bubble{
        padding: 9px 12px;
        font-size: 13.5px;
        line-height: 1.65;
        color: #1f2a37;
        background: #fff;
        border: 1px solid #e6ebf2;
        border-radius: 4px 12px 12px 12px;
        white-space: pre-wrap;
        word-break: break-word;
        box-shadow: 0 1px 2px rgba(31, 42, 55, .03);
    }
    .chat-msg.mine .chat-bubble{
        color: #fff;
        background: linear-gradient(135deg, #ff7a45 0%, #f5622b 100%);
        border-color: transparent;
        border-radius: 12px 4px 12px 12px;
        box-shadow: 0 4px 10px rgba(245, 98, 43, .18);
    }
    .chat-sync-tip{
        text-align: center;
        font-size: 11.5px;
        color: #b3bcc7;
        padding: 4px 0 2px;
    }
    .chat-quick{
        flex: none;
        padding: 9px 14px 4px;
        border-top: 1px solid #eef1f5;
        background: #fff;
        display: flex;
        align-items: flex-start;
        gap: 8px;
    }
    .chat-quick-label{
        flex: none;
        font-size: 11.5px;
        color: #9aa5b1;
        line-height: 26px;
    }
    .chat-quick-chips{
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        min-width: 0;
    }
    .chat-quick-chip{
        padding: 4px 9px;
        font-size: 12px;
        line-height: 18px;
        color: #3f6ca8;
        background: #f2f7ff;
        border: 1px solid #d9e8ff;
        border-radius: 999px;
        cursor: pointer;
        transition: all .16s;
    }
    .chat-quick-chip:hover:not(:disabled){
        background: #e6f1ff;
        border-color: #9fc8ff;
    }
    .chat-quick-chip:disabled{
        opacity: .6;
        cursor: not-allowed;
    }
    .chat-compose{
        flex: none;
        padding: 8px 14px 12px;
        background: #fff;
        border-top: 1px solid #eef1f5;
    }
    .chat-input{
        width: 100%;
        box-sizing: border-box;
        resize: none;
        padding: 9px 12px;
        font-size: 13.5px;
        line-height: 1.55;
        color: #1f2a37;
        background: #f7f9fc;
        border: 1px solid #e3e8ef;
        border-radius: 10px;
        outline: none;
        font-family: inherit;
        transition: border-color .16s, box-shadow .16s;
    }
    .chat-input:focus{
        border-color: #ff9a6b;
        background: #fff;
        box-shadow: 0 0 0 3px rgba(245, 98, 43, .08);
    }
    .chat-compose-foot{
        display: flex;
        align-items: center;
        gap: 10px;
        margin-top: 7px;
    }
    .chat-count{
        font-size: 11.5px;
        color: #b3bcc7;
    }
    .chat-error{
        flex: 1;
        font-size: 12px;
        color: #d93025;
        text-align: right;
    }
    .chat-send{
        flex: none;
        margin-left: auto;
        padding: 0 20px;
        height: 34px;
        line-height: 34px;
        font-size: 13px;
        font-weight: 600;
        color: #fff;
        background: linear-gradient(135deg, #ff7a45, #f5622b);
        border: none;
        border-radius: 9px;
        cursor: pointer;
        transition: filter .16s;
    }
    .chat-send:hover:not(:disabled){
        filter: brightness(1.04);
    }
    .chat-send.disabled,
    .chat-send:disabled{
        background: #c3ccd6;
        cursor: not-allowed;
        filter: none;
    }
    @media (max-width: 560px){
        .chat-list{ padding: 12px 10px 8px; }
        .chat-msg{ max-width: 94%; }
        .chat-quick{ padding: 8px 10px 4px; flex-direction: column; gap: 4px; }
        .chat-quick-label{ line-height: 18px; }
        .chat-compose{ padding: 8px 10px 10px; }
    }
</style>
