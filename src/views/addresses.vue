<template>
    <div class="addr-page">
        <div class="addr-head">
            <div>
                <router-link to="/mine" class="addr-back">← 返回个人中心</router-link>
                <h1>收货地址</h1>
                <p>最多可保存多个收货地址，下单时在确认订单页直接选择；默认地址会优先选中</p>
            </div>
            <button type="button" class="addr-btn primary" v-if="!showForm" @click="openCreate">+ 新增收货地址</button>
        </div>

        <!-- 新增 / 编辑表单 -->
        <div class="addr-form-card" v-if="showForm">
            <div class="addr-form-title">
                {{ form.id ? '编辑收货地址' : '新增收货地址' }}
                <span class="addr-form-sub">带 * 为必填项</span>
            </div>
            <div class="addr-form-row">
                <div class="addr-field">
                    <label>收货人 <i>*</i></label>
                    <input type="text" maxlength="20" v-model="form.recipient" placeholder="请填写收货人姓名">
                </div>
                <div class="addr-field">
                    <label>手机号 <i>*</i></label>
                    <input type="tel" maxlength="11" v-model="form.phone" placeholder="11 位手机号">
                </div>
            </div>
            <div class="addr-field">
                <label>详细地址 <i>*</i></label>
                <textarea rows="2" maxlength="120" v-model="form.address"
                          placeholder="省市区 + 街道门牌号，例如：北京市海淀区中关村大街 1 号 3 栋 502"></textarea>
            </div>
            <div class="addr-form-foot">
                <label class="addr-check">
                    <input type="checkbox" v-model="form.isDefault"> 设为默认地址
                </label>
                <div class="addr-form-btns">
                    <button type="button" class="addr-btn" :disabled="saving" @click="closeForm">取消</button>
                    <button type="button" class="addr-btn primary" :disabled="saving" @click="saveForm">
                        {{ saving ? '保存中…' : '保存地址' }}
                    </button>
                </div>
            </div>
            <div class="addr-error" v-if="formError">{{ formError }}</div>
        </div>

        <div class="addr-loading" v-if="!loaded">地址加载中…</div>

        <template v-else>
            <div class="addr-list" v-if="addresses.length">
                <div class="addr-card" v-for="a in addresses" :key="a.id" :class="{ def: a.isDefault }">
                    <div class="addr-card-main">
                        <div class="addr-card-top">
                            <b>{{ a.recipient }}</b>
                            <span class="addr-phone">{{ a.phone }}</span>
                            <em class="addr-default-tag" v-if="a.isDefault">默认地址</em>
                        </div>
                        <div class="addr-card-text">{{ a.address }}</div>
                    </div>
                    <div class="addr-card-ops">
                        <button type="button" class="addr-op" v-if="!a.isDefault"
                                :disabled="acting === a.id" @click="setDefault(a)">设为默认</button>
                        <button type="button" class="addr-op" @click="openEdit(a)">编辑</button>
                        <button type="button" class="addr-op danger" :disabled="acting === a.id"
                                @click="remove(a)">{{ acting === a.id ? '删除中…' : '删除' }}</button>
                    </div>
                </div>
            </div>
            <div class="addr-empty" v-else>
                <div class="addr-empty-icon">📍</div>
                <h2>还没有收货地址</h2>
                <p>添加一个常用的收货地址，下单时就能直接选用</p>
                <button type="button" class="addr-btn primary" @click="openCreate">+ 新增收货地址</button>
            </div>
        </template>

        <div class="addr-toast" v-if="toast">{{ toast }}</div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../api';

    export default {
        name: 'addresses',
        data(){
            return {
                addresses: [],
                loaded: false,
                showForm: false,
                saving: false,
                acting: null,
                formError: '',
                toast: '',
                timer: null,
                form: { id: null, recipient: '', phone: '', address: '', isDefault: false }
            };
        },
        created(){
            this.loadAddresses();
        },
        beforeDestroy(){
            if(this.timer) clearTimeout(this.timer);
        },
        methods: {
            showToast(msg){
                this.toast = msg;
                if(this.timer) clearTimeout(this.timer);
                this.timer = setTimeout(() => { this.toast = ''; }, 2000);
            },
            loadAddresses(){
                return api('/api/addresses')
                    .then(result => {
                        this.loaded = true;
                        if(handleUnauthorized(result)) return;
                        if(result.ok){
                            this.addresses = result.data.addresses || [];
                        }else{
                            this.showToast(result.data.message || '地址加载失败');
                        }
                    })
                    .catch(() => {
                        this.loaded = true;
                        this.showToast('网络异常，请确认后端服务已启动');
                    });
            },
            openCreate(){
                this.form = {
                    id: null, recipient: '', phone: '', address: '',
                    isDefault: !this.addresses.length
                };
                this.formError = '';
                this.showForm = true;
            },
            openEdit(a){
                this.form = {
                    id: a.id,
                    recipient: a.recipient,
                    phone: a.phone,
                    address: a.address,
                    isDefault: !!a.isDefault
                };
                this.formError = '';
                this.showForm = true;
            },
            closeForm(){
                if(this.saving) return;
                this.showForm = false;
                this.formError = '';
            },
            saveForm(){
                if(this.saving) return;
                this.formError = '';
                const recipient = this.form.recipient.trim();
                const phone = this.form.phone.trim();
                const address = this.form.address.trim();
                if(!recipient){ this.formError = '请填写收货人姓名'; return; }
                if(!/^1[3-9]\d{9}$/.test(phone)){ this.formError = '请填写正确的 11 位手机号'; return; }
                if(!address){ this.formError = '请填写详细收货地址'; return; }
                const isEdit = !!this.form.id;
                const payload = {
                    recipient: recipient,
                    phone: phone,
                    address: address,
                    isDefault: !!this.form.isDefault
                };
                this.saving = true;
                api(isEdit ? '/api/addresses/' + this.form.id : '/api/addresses', {
                    method: isEdit ? 'PUT' : 'POST',
                    body: JSON.stringify(payload)
                }).then(result => {
                    this.saving = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.formError = result.data.message || '保存失败';
                        return;
                    }
                    this.showForm = false;
                    this.showToast(result.data.message || '地址已保存');
                    this.loadAddresses();
                }).catch(() => {
                    this.saving = false;
                    this.formError = '网络异常，请稍后重试';
                });
            },
            setDefault(a){
                if(this.acting) return;
                this.acting = a.id;
                api('/api/addresses/' + a.id + '/default', { method: 'PATCH' })
                    .then(result => {
                        this.acting = null;
                        if(handleUnauthorized(result)) return;
                        if(!result.ok){
                            this.showToast(result.data.message || '操作失败');
                            return;
                        }
                        this.showToast('已设为默认地址');
                        this.loadAddresses();
                    })
                    .catch(() => {
                        this.acting = null;
                        this.showToast('网络异常，请稍后重试');
                    });
            },
            remove(a){
                if(this.acting) return;
                if(!window.confirm('确定删除「' + a.recipient + '」的这个收货地址吗？')) return;
                this.acting = a.id;
                api('/api/addresses/' + a.id, { method: 'DELETE' })
                    .then(result => {
                        this.acting = null;
                        if(handleUnauthorized(result)) return;
                        if(!result.ok){
                            this.showToast(result.data.message || '删除失败');
                            return;
                        }
                        this.showToast(result.data.message || '地址已删除');
                        this.loadAddresses();
                    })
                    .catch(() => {
                        this.acting = null;
                        this.showToast('网络异常，请稍后重试');
                    });
            }
        }
    };
</script>

<style scoped>
    .addr-page{
        max-width: 860px;
        margin: 0 auto;
        padding: 24px 20px 56px;
    }
    .addr-head{
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 18px;
    }
    .addr-back{
        display: inline-block;
        margin-bottom: 8px;
        font-size: 13px;
        color: #8b96a3;
    }
    .addr-back:hover{ color: #2d8cf0; }
    .addr-head h1{
        font-size: 24px;
        font-weight: 700;
        color: #1f2a37;
    }
    .addr-head p{
        margin-top: 6px;
        font-size: 13px;
        color: #8b96a3;
        line-height: 1.6;
    }
    .addr-btn{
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
        border: 1px solid #e2e8f0;
        border-radius: 999px;
        cursor: pointer;
        transition: all .16s;
    }
    .addr-btn:hover:not(:disabled){
        color: #2d8cf0;
        border-color: #bcdcff;
    }
    .addr-btn.primary{
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0, #4aa3ff);
        border-color: transparent;
        box-shadow: 0 6px 16px rgba(45,140,240,.24);
    }
    .addr-btn.primary:hover:not(:disabled){ color: #fff; }
    .addr-btn:disabled{ opacity: .6; cursor: not-allowed; }
    .addr-form-card{
        margin-bottom: 16px;
        padding: 20px 22px;
        background: #fff;
        border: 1px solid #dbeafe;
        border-radius: 16px;
        box-shadow: 0 8px 24px rgba(45,140,240,.08);
    }
    .addr-form-title{
        display: flex;
        align-items: baseline;
        gap: 10px;
        margin-bottom: 14px;
        font-size: 15px;
        font-weight: 700;
        color: #1f2a37;
    }
    .addr-form-sub{
        font-size: 12px;
        font-weight: 400;
        color: #9aa5b1;
    }
    .addr-form-row{
        display: flex;
        gap: 14px;
    }
    .addr-field{
        flex: 1;
        min-width: 0;
        margin-bottom: 12px;
    }
    .addr-field label{
        display: block;
        margin-bottom: 6px;
        font-size: 12.5px;
        color: #5c6b77;
    }
    .addr-field label i{
        font-style: normal;
        color: #e4393c;
    }
    .addr-field input,
    .addr-field textarea{
        display: block;
        width: 100%;
        box-sizing: border-box;
        padding: 9px 12px;
        font-family: inherit;
        font-size: 13px;
        line-height: 1.6;
        color: #1f2a37;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        outline: none;
        resize: vertical;
        transition: border-color .18s, box-shadow .18s;
    }
    .addr-field input:focus,
    .addr-field textarea:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.1);
    }
    .addr-form-foot{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        margin-top: 4px;
    }
    .addr-check{
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        color: #4a5a6a;
        cursor: pointer;
    }
    .addr-form-btns{
        display: flex;
        gap: 10px;
    }
    .addr-error{
        margin-top: 10px;
        padding: 9px 12px;
        font-size: 13px;
        color: #d92d20;
        background: #fef3f2;
        border: 1px solid #fde2df;
        border-radius: 8px;
    }
    .addr-loading{
        padding: 60px 0;
        text-align: center;
        font-size: 13px;
        color: #8b96a3;
    }
    .addr-list{
        display: flex;
        flex-direction: column;
        gap: 12px;
    }
    .addr-card{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        padding: 16px 20px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 14px;
        transition: border-color .18s, box-shadow .18s;
    }
    .addr-card.def{
        border-color: #bcdcff;
        box-shadow: 0 4px 16px rgba(45,140,240,.08);
    }
    .addr-card-main{
        flex: 1;
        min-width: 0;
    }
    .addr-card-top{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
    }
    .addr-card-top b{
        font-size: 14.5px;
        color: #1f2a37;
    }
    .addr-phone{
        font-size: 13px;
        color: #5c6b77;
      font-family: Consolas, Monaco, monospace;
    }
    .addr-default-tag{
        padding: 1px 8px;
        font-size: 11px;
        font-style: normal;
        color: #2d8cf0;
        background: #eaf3ff;
        border-radius: 4px;
    }
    .addr-card-text{
        margin-top: 6px;
        font-size: 13px;
        line-height: 1.7;
        color: #5c6b77;
        word-break: break-word;
    }
    .addr-card-ops{
        flex: none;
        display: flex;
        align-items: center;
        gap: 4px;
    }
    .addr-op{
        padding: 5px 10px;
        font-size: 12.5px;
        font-family: inherit;
        color: #2d8cf0;
        background: transparent;
        border: none;
        border-radius: 6px;
        cursor: pointer;
        transition: background .16s;
    }
    .addr-op:hover:not(:disabled){ background: #eff6ff; }
    .addr-op.danger{ color: #e4393c; }
    .addr-op.danger:hover:not(:disabled){ background: #fef2f2; }
    .addr-op:disabled{ opacity: .5; cursor: not-allowed; }
    .addr-empty{
        padding: 60px 20px;
        text-align: center;
        background: #fff;
        border: 1px dashed #e2e8f0;
        border-radius: 16px;
    }
    .addr-empty-icon{ font-size: 36px; line-height: 1; }
    .addr-empty h2{
        margin-top: 12px;
        font-size: 17px;
        color: #1f2a37;
    }
    .addr-empty p{
        margin: 8px 0 18px;
        font-size: 13px;
        color: #8b96a3;
    }
    .addr-toast{
        position: fixed;
        left: 50%;
        bottom: 92px;
        z-index: 120;
        transform: translateX(-50%);
        max-width: 80vw;
        padding: 10px 22px;
        font-size: 13px;
        color: #fff;
        background: rgba(31,42,55,.88);
        border-radius: 999px;
        box-shadow: 0 10px 26px rgba(31,42,55,.22);
        white-space: nowrap;
    }
    @media (max-width: 640px){
        .addr-page{ padding: 16px 12px 40px; }
        .addr-head h1{ font-size: 20px; }
        .addr-form-row{ flex-direction: column; gap: 0; }
        .addr-card{ flex-direction: column; align-items: flex-start; padding: 14px 16px; }
        .addr-card-ops{ width: 100%; justify-content: flex-end; border-top: 1px dashed #eef1f5; padding-top: 8px; }
    }
</style>
