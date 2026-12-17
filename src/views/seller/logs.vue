<template>
    <div class="seller-page">
        <div class="page-head">
            <div>
                <h1>操作日志</h1>
                <p>记录当前账号的登录、下单、发货、退款 / 退货、商品与店铺资料修改等关键操作，最多展示最近 200 条</p>
            </div>
            <div class="btn primary" :class="{ disabled: loading }" @click="loadLogs">
                {{ loading ? '刷新中…' : '刷新日志' }}
            </div>
        </div>

        <div class="page-tip" v-if="pageTip">{{ pageTip }}</div>
        <div class="page-tip error" v-if="pageError">{{ pageError }}</div>

        <div class="log-card">
            <div class="log-toolbar">
                <span class="log-count">共 {{ filteredLogs.length }} 条记录</span>
                <div class="log-filter">
                    <span class="log-chip" :class="{ on: filter === '' }" @click="filter = ''">全部</span>
                    <span class="log-chip" :class="{ on: filter === 'order' }" @click="filter = 'order'">订单相关</span>
                    <span class="log-chip" :class="{ on: filter === 'product' }" @click="filter = 'product'">商品相关</span>
                    <span class="log-chip" :class="{ on: filter === 'account' }" @click="filter = 'account'">账号与店铺</span>
                </div>
            </div>
            <div class="empty" v-if="loading && !logs.length">日志加载中…</div>
            <div class="empty" v-else-if="!filteredLogs.length">暂无相关操作记录</div>
            <table class="log-table" v-else>
                <thead>
                    <tr>
                        <th style="width:120px">时间</th>
                        <th style="width:130px">操作</th>
                        <th style="width:170px">操作对象</th>
                        <th>详情</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="log in filteredLogs" :key="log.id">
                        <td class="log-time">{{ log.createdAt }}</td>
                        <td>
                            <span class="log-action" :class="kindClass(log.action)">{{ log.actionText }}</span>
                        </td>
                        <td class="log-target">{{ log.target || '—' }}</td>
                        <td class="log-detail">{{ log.detail || '—' }}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../../api';

    export default {
        name: 'seller-logs',
        data(){
            return {
                logs: [],
                loading: false,
                filter: '',
                pageTip: '',
                pageError: ''
            };
        },
        computed: {
            filteredLogs(){
                const f = this.filter;
                if(!f) return this.logs;
                const orderActions = ['order_create', 'order_confirm', 'order_ship', 'order_return', 'return_approve', 'return_reject', 'login', 'logout', 'register', 'profile_update', 'password_change', 'shop_update'];
                const productActions = ['product_create', 'product_update', 'product_delete', 'product_status', 'product_batch_price', 'site_update', 'coupon_create', 'coupon_delete'];
                if(f === 'order') return this.logs.filter(l => orderActions.indexOf(l.action) > -1 && l.action.indexOf('order') === 0 || l.action === 'return_approve' || l.action === 'return_reject');
                if(f === 'product') return this.logs.filter(l => productActions.indexOf(l.action) > -1 && l.action !== 'site_update' && l.action !== 'coupon_create' && l.action !== 'coupon_delete');
                if(f === 'account') return this.logs.filter(l => ['login', 'logout', 'register', 'profile_update', 'password_change', 'shop_update'].indexOf(l.action) > -1);
                return this.logs;
            }
        },
        created(){
            this.loadLogs();
        },
        methods: {
            kindClass(action){
                if(!action) return '';
                if(action.indexOf('order') === 0 || action.indexOf('return') === 0) return 'order';
                if(action.indexOf('product') === 0) return 'product';
                if(action === 'site_update' || action.indexOf('coupon') === 0) return 'site';
                return 'account';
            },
            loadLogs(){
                if(this.loading) return;
                this.loading = true;
                this.pageError = '';
                this.pageTip = '';
                api('/api/logs?limit=100').then(result => {
                    this.loading = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.pageError = result.data.message || '日志加载失败';
                        return;
                    }
                    this.logs = result.data.logs || [];
                }).catch(() => {
                    this.loading = false;
                    this.pageError = '网络异常，请稍后重试';
                });
            }
        }
    };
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
        gap: 14px;
        flex-wrap: wrap;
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
        line-height: 1.6;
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
    .page-tip.error{
        color: #d92d20;
        background: #fef3f2;
        border-color: #fde2df;
    }
    .btn{
        display: inline-block;
        padding: 9px 20px;
        font-size: 13px;
        border-radius: 7px;
        cursor: pointer;
        user-select: none;
        white-space: nowrap;
    }
    .btn.primary{
        color: #fff;
        background: #2d8cf0;
    }
    .btn.disabled{
        opacity: .55;
        cursor: not-allowed;
    }
    .log-card{
        padding: 18px 20px;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 12px;
        overflow-x: auto;
    }
    .log-toolbar{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        margin-bottom: 12px;
    }
    .log-count{
        font-size: 12.5px;
        color: #8b96a3;
    }
    .log-filter{
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }
    .log-chip{
        padding: 4px 12px;
        font-size: 12px;
        color: #4a5a6a;
        background: #f7f9fc;
        border-radius: 999px;
        cursor: pointer;
        user-select: none;
    }
    .log-chip.on{
        color: #fff;
        background: #2d8cf0;
    }
    .empty{
        padding: 44px 0;
        text-align: center;
        font-size: 13px;
        color: #8b96a3;
    }
    .log-table{
        width: 100%;
        border-collapse: collapse;
        font-size: 12.5px;
    }
    .log-table th{
        padding: 10px 8px;
        text-align: left;
        font-weight: 500;
        color: #8b96a3;
        background: #f8fafc;
        border-bottom: 1px solid #eef1f5;
        white-space: nowrap;
    }
    .log-table td{
        padding: 10px 8px;
        vertical-align: top;
        color: #4a5a6a;
        line-height: 1.6;
        border-bottom: 1px solid #f2f5f9;
    }
    .log-table tr:last-child td{ border-bottom: none; }
    .log-time{
        color: #8b96a3;
        white-space: nowrap;
    }
    .log-action{
        display: inline-block;
        padding: 2px 9px;
        font-size: 11.5px;
        border-radius: 999px;
        white-space: nowrap;
        color: #2d6cdf;
        background: #eef4ff;
    }
    .log-action.order{ color: #0f8a4d; background: #eefaf2; }
    .log-action.product{ color: #b25a08; background: #fff6e8; }
    .log-action.site{ color: #6b4ce6; background: #f2eeff; }
    .log-action.account{ color: #2d6cdf; background: #eef4ff; }
    .log-target{
        color: #5c6b77;
        word-break: break-word;
    }
    .log-detail{
        word-break: break-word;
    }
    @media (max-width: 640px){
        .seller-page{ margin: 12px; }
        .page-head{ flex-direction: column; align-items: flex-start; }
        .log-card{ padding: 14px 12px; }
    }
</style>
