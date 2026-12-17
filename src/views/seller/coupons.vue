<template>
    <div class="seller-page">
        <div class="page-head">
            <div>
                <h1>优惠券管理</h1>
                <p>这里只列出并管理「{{ shopName || '本店铺' }}」自己的专享券（买家端仅限本店商品使用）；可设置有效期与发放数量，过期或领完自动失效。</p>
            </div>
            <div class="btn primary" @click="openCreate">+ 新增优惠券</div>
        </div>

        <div class="page-tip" v-if="pageTip">{{ pageTip }}</div>

        <div class="panel">
            <table class="table" v-if="coupons.length">
                <thead>
                    <tr>
                        <th>券码</th>
                        <th>面额</th>
                        <th>使用门槛</th>
                        <th>每人限用</th>
                        <th>有效期至</th>
                        <th>发放 / 领取</th>
                        <th>已使用</th>
                        <th>备注</th>
                        <th>状态</th>
                        <th style="width:160px">操作</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="c in coupons" :key="c.code">
                        <td class="mono">{{ c.code }}</td>
                        <td class="amount">-¥{{ c.amount }}</td>
                        <td>{{ c.minAmount > 0 ? '满 ¥' + c.minAmount + ' 可用' : '无门槛' }}</td>
                        <td>{{ c.perUserLimit }} 次 / 人</td>
                        <td class="nowrap">
                            <template v-if="c.validUntil">{{ formatTime(c.validUntil) }}</template>
                            <span v-else class="muted">长期有效</span>
                            <div class="expired-tag" v-if="c.expired">已过期</div>
                        </td>
                        <td class="nowrap">
                            <template v-if="c.totalStock >= 0">
                                已领 {{ c.claimedCount }} / {{ c.totalStock }}
                                <div class="muted" :class="{ warn: c.remaining === 0 }">
                                    {{ c.remaining === 0 ? '已领完' : '剩余 ' + c.remaining + ' 张' }}
                                </div>
                            </template>
                            <template v-else>
                                不限量
                                <div class="muted">已领 {{ c.claimedCount }} 张</div>
                            </template>
                        </td>
                        <td>{{ c.usedCount }} 次</td>
                        <td class="remark">{{ c.remark || '—' }}</td>
                        <td>
                            <span class="badge" :class="c.expired ? 'exp' : (c.enabled ? 'on' : 'off')">
                                {{ c.expired ? '已过期' : (c.enabled ? '启用中' : '已停用') }}
                            </span>
                        </td>
                        <td class="ops">
                            <span class="op" @click="openEdit(c)">编辑</span>
                            <span class="op" @click="toggleCoupon(c)">{{ c.enabled ? '停用' : '启用' }}</span>
                            <span class="op danger" v-if="c.usedCount === 0" @click="askDelete(c)">删除</span>
                        </td>
                    </tr>
                </tbody>
            </table>
            <div class="empty" v-if="loaded && !coupons.length">还没有优惠券，点击右上角「新增优惠券」</div>
            <div class="empty" v-if="!loaded">加载中…</div>
        </div>

        <!-- 新增 / 编辑优惠券弹窗 -->
        <div class="mask" v-if="showForm" @click.self="closeForm">
            <div class="dialog small">
                <div class="dialog-title">{{ formMode === 'edit' ? '编辑优惠券' : '新增优惠券' }}</div>
                <div class="dialog-body">
                    <div class="field">
                        <div class="label">优惠码 <span class="req">必填</span></div>
                        <input class="input" v-model="form.code" maxlength="24" :disabled="formMode === 'edit'"
                               placeholder="2~24 位字母、数字、下划线或减号，如 SALE50">
                        <div class="field-tip" v-if="formMode === 'edit'">优惠码创建后不可修改</div>
                    </div>
                    <div class="row">
                        <div class="field">
                            <div class="label">面额（元） <span class="req">必填</span></div>
                            <input class="input" type="number" min="0" v-model="form.amount" placeholder="如 100">
                        </div>
                        <div class="field">
                            <div class="label">使用门槛（元）</div>
                            <input class="input" type="number" min="0" v-model="form.minAmount" placeholder="0 表示无门槛">
                        </div>
                    </div>
                    <div class="row">
                        <div class="field">
                            <div class="label">每人限用次数</div>
                            <input class="input" type="number" min="1" step="1" v-model="form.perUserLimit" placeholder="1">
                        </div>
                        <div class="field">
                            <div class="label">发放数量（张）</div>
                            <input class="input" type="number" min="1" step="1" v-model="form.totalStock"
                                   placeholder="留空表示不限量">
                        </div>
                    </div>
                    <div class="row">
                        <div class="field">
                            <div class="label">有效期至 <span class="label-hint">留空表示长期有效</span></div>
                            <input class="input" type="datetime-local" v-model="form.validUntil">
                        </div>
                        <div class="field">
                            <div class="label">备注</div>
                            <input class="input" v-model="form.remark" maxlength="40" placeholder="如 满 500 可用">
                        </div>
                    </div>
                    <div class="field-tip" v-if="formMode === 'create' && form.validUntil">
                        默认有效期为 30 天后，可按需调整；过期后买家无法领取和使用。
                    </div>
                    <div class="form-error" v-if="formError">{{ formError }}</div>
                </div>
                <div class="dialog-foot">
                    <span class="btn ghost" @click="closeForm">取消</span>
                    <span class="btn primary" :class="{ disabled: saving }" @click="saveForm">
                        {{ saving ? '保存中…' : (formMode === 'edit' ? '保存修改' : '创建') }}
                    </span>
                </div>
            </div>
        </div>

        <!-- 删除确认 -->
        <div class="mask" v-if="deleteTarget" @click.self="deleteTarget = null">
            <div class="dialog small">
                <div class="dialog-title">删除优惠券</div>
                <div class="dialog-body">
                    <p class="confirm-text">确定删除优惠券「{{ deleteTarget.code }}」吗？删除后买家将无法再使用。</p>
                    <div class="form-error" v-if="formError">{{ formError }}</div>
                </div>
                <div class="dialog-foot">
                    <span class="btn ghost" @click="deleteTarget = null">取消</span>
                    <span class="btn danger" :class="{ disabled: saving }" @click="confirmDelete">确认删除</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../../api';
    export default {
        name: "seller-coupons",
        data(){
            return {
                coupons: [],
                loaded: false,
                pageTip: '',
                showForm: false,
                saving: false,
                formError: '',
                deleteTarget: null,
                // create 新增 / edit 编辑
                formMode: 'create',
                form: {
                    code: '', amount: '', minAmount: 0, perUserLimit: 1, remark: '',
                    validUntil: '', totalStock: ''
                }
            }
        },
        computed: {
            shopName(){
                return this.$store.state.shopName || '';
            }
        },
        created(){
            this.fetchCoupons();
        },
        methods: {
            // 服务端时间 "YYYY-MM-DD HH:mm:ss" -> 展示到分钟
            formatTime(str){
                return String(str || '').replace('T', ' ').slice(0, 16);
            },
            // 默认有效期：30 天后（datetime-local 需要 YYYY-MM-DDTHH:mm）
            defaultValidUntil(){
                const d = new Date(Date.now() + 30 * 24 * 3600 * 1000);
                const p = n => (n < 10 ? '0' + n : '' + n);
                return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
                    + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
            },
            fetchCoupons(){
                api('/api/seller/coupons').then(result => {
                    this.loaded = true;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.pageTip = result.data.message || '加载失败';
                        return;
                    }
                    this.coupons = result.data.coupons || [];
                }).catch(() => {
                    this.loaded = true;
                    this.pageTip = '网络异常，请确认后端服务已启动';
                });
            },
            openCreate(){
                this.formMode = 'create';
                this.form = {
                    code: '', amount: '', minAmount: 0, perUserLimit: 1, remark: '',
                    validUntil: this.defaultValidUntil(), totalStock: ''
                };
                this.formError = '';
                this.pageTip = '';
                this.showForm = true;
            },
            openEdit(c){
                this.formMode = 'edit';
                const validUntil = c.validUntil
                    ? String(c.validUntil).replace(' ', 'T').slice(0, 16)
                    : '';
                this.form = {
                    code: c.code,
                    amount: c.amount,
                    minAmount: c.minAmount,
                    perUserLimit: c.perUserLimit,
                    remark: c.remark || '',
                    validUntil: validUntil,
                    totalStock: c.totalStock >= 0 ? c.totalStock : ''
                };
                this.formError = '';
                this.pageTip = '';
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
                const isEdit = this.formMode === 'edit';
                const code = String(this.form.code || '').trim();
                if(!isEdit && !/^[A-Za-z0-9_-]{2,24}$/.test(code)){
                    this.formError = '优惠码只能由 2~24 位字母、数字、下划线或减号组成';
                    return;
                }
                const amount = Number(this.form.amount);
                if(!(amount > 0)){
                    this.formError = '请填写正确的优惠面额';
                    return;
                }
                const minAmount = Number(this.form.minAmount || 0);
                if(!(minAmount >= 0)){
                    this.formError = '使用门槛不能小于 0';
                    return;
                }
                const limit = Number(this.form.perUserLimit);
                if(!(limit >= 1) || Math.floor(limit) !== limit){
                    this.formError = '每人限用次数必须是不小于 1 的整数';
                    return;
                }
                // 发放数量：留空表示不限量；填写时必须是不小于 1 的整数
                let totalStock = '';
                if(this.form.totalStock !== '' && this.form.totalStock !== null){
                    const stockNum = Number(this.form.totalStock);
                    if(!(stockNum >= 1) || Math.floor(stockNum) !== stockNum){
                        this.formError = '发放数量必须是不小于 1 的整数，留空表示不限量';
                        return;
                    }
                    totalStock = stockNum;
                }
                // 有效期至：datetime-local 的 "YYYY-MM-DDTHH:mm" 转成服务端接受的格式，留空表示长期有效
                const validUntil = this.form.validUntil
                    ? String(this.form.validUntil).replace('T', ' ').slice(0, 16)
                    : '';
                const payload = {
                    amount: amount,
                    minAmount: minAmount,
                    perUserLimit: limit,
                    remark: this.form.remark,
                    validUntil: validUntil,
                    totalStock: totalStock
                };
                this.saving = true;
                api(isEdit
                    ? '/api/seller/coupons/' + encodeURIComponent(code)
                    : '/api/seller/coupons', {
                    method: isEdit ? 'PATCH' : 'POST',
                    body: JSON.stringify(isEdit ? payload : Object.assign({ code: code }, payload))
                }).then(result => {
                    this.saving = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.formError = result.data.message || (isEdit ? '保存失败' : '创建失败');
                        return;
                    }
                    this.showForm = false;
                    this.pageTip = result.data.message || (isEdit ? '优惠券已更新' : '优惠券已创建');
                    this.fetchCoupons();
                }).catch(() => {
                    this.saving = false;
                    this.formError = '网络异常，请稍后重试';
                });
            },
            toggleCoupon(c){
                api('/api/seller/coupons/' + encodeURIComponent(c.code), {
                    method: 'PATCH',
                    body: JSON.stringify({ enabled: !c.enabled })
                }).then(result => {
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.pageTip = result.data.message || '操作失败';
                        return;
                    }
                    this.pageTip = result.data.message || '操作成功';
                    this.fetchCoupons();
                }).catch(() => {
                    this.pageTip = '网络异常，请稍后重试';
                });
            },
            askDelete(c){
                this.formError = '';
                this.deleteTarget = c;
            },
            confirmDelete(){
                if(!this.deleteTarget || this.saving) return;
                this.saving = true;
                api('/api/seller/coupons/' + encodeURIComponent(this.deleteTarget.code), {
                    method: 'DELETE'
                }).then(result => {
                    this.saving = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.formError = result.data.message || '删除失败';
                        return;
                    }
                    this.pageTip = result.data.message || '优惠券已删除';
                    this.deleteTarget = null;
                    this.fetchCoupons();
                }).catch(() => {
                    this.saving = false;
                    this.formError = '网络异常，请稍后重试';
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
        color: #0f8a4d;
        background: #eefaf2;
        border: 1px solid #d5f2e2;
        border-radius: 6px;
    }
    .panel{
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 10px;
        overflow: hidden;
    }
    .table{
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
    }
    .table th{
        padding: 12px;
        text-align: left;
        font-weight: 400;
        color: #7a8794;
        background: #f7f9fc;
        border-bottom: 1px solid #eef1f5;
        white-space: nowrap;
    }
    .table td{
        padding: 12px;
        color: #3c4854;
        border-bottom: 1px solid #f1f4f8;
        vertical-align: middle;
    }
    .table tr:last-child td{
        border-bottom: none;
    }
    .mono{
        font-family: Consolas, Monaco, monospace;
        font-size: 13px;
        color: #222;
        font-weight: 600;
    }
    .amount{
        color: #f2352e;
        font-size: 14px;
        font-weight: 600;
    }
    .remark{
        color: #7a8794;
    }
    .badge{
        display: inline-block;
        padding: 2px 10px;
        font-size: 12px;
        border-radius: 12px;
    }
    .badge.on{ color: #0f8a4d; background: #eaf7f0; border: 1px solid #bfe6d2; }
    .badge.off{ color: #77828f; background: #f1f3f6; border: 1px solid #dde2e8; }
    .badge.exp{ color: #b26a00; background: #fff4e0; border: 1px solid #ffddad; }
    .muted{
        margin-top: 2px;
        font-size: 11.5px;
        color: #9aa5b1;
    }
    .muted.warn{ color: #e4393c; font-weight: 600; }
    .expired-tag{
        display: inline-block;
        margin-top: 3px;
        padding: 1px 6px;
        font-size: 11px;
        color: #b26a00;
        background: #fff4e0;
        border-radius: 4px;
    }
    .nowrap{ white-space: nowrap; }
    .ops{
        white-space: nowrap;
    }
    .op{
        margin-right: 12px;
        font-size: 13px;
        color: #2d8cf0;
        cursor: pointer;
    }
    .op:hover{
        text-decoration: underline;
    }
    .op.danger{
        color: #f2352e;
        margin-right: 0;
    }
    .empty{
        padding: 48px 0;
        text-align: center;
        color: #8b96a3;
    }
    .btn{
        display: inline-block;
        padding: 9px 20px;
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
        width: 460px;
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
    .dialog-foot{
        display: flex;
        justify-content: flex-end;
        padding: 0 24px 20px;
    }
    .dialog-foot .btn{
        margin-left: 10px;
    }
    .row{
        display: flex;
        gap: 12px;
    }
    .field{
        flex: 1;
        min-width: 0;
        margin-bottom: 12px;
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
        color: #222;
        border: 1px solid #dddee1;
        border-radius: 6px;
        outline: none;
        transition: border-color .2s, box-shadow .2s;
    }
    .input:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.12);
    }
    .input:disabled{
        color: #8b96a3;
        background: #f5f7fa;
        cursor: not-allowed;
    }
    .field-tip{
        margin-top: 4px;
        font-size: 11.5px;
        line-height: 1.6;
        color: #9aa5b1;
    }
    .label-hint{
        margin-left: 4px;
        font-size: 11px;
        color: #9aa5b1;
    }
    .form-error{
        margin-top: 4px;
        padding: 9px 12px;
        font-size: 13px;
        color: #d92d20;
        background: #fef3f2;
        border: 1px solid #fde2df;
        border-radius: 6px;
    }
    .confirm-text{
        font-size: 13px;
        line-height: 1.8;
        color: #5c6b77;
    }
    @media (max-width: 640px){
        .seller-page{ margin: 12px; }
        .page-head{ flex-direction: column; align-items: flex-start; }
        .page-head .btn{ margin-top: 10px; }
        .panel{ overflow-x: auto; }
    }
</style>
