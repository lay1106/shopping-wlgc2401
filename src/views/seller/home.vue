<template>
    <div class="seller-page">
        <!-- 顶部欢迎条 -->
        <div class="seller-banner">
            <div>
                <h1>{{ shopName || '卖家工作台' }}</h1>
                <p>欢迎回来，{{ username }}。这里是本店铺的经营概览，只展示「{{ shopName || '我的店铺' }}」自己的商品、订单和买家评价。</p>
            </div>
            <div class="seller-banner-actions">
                <router-link to="/seller/products" class="banner-btn">商品管理</router-link>
                <router-link to="/seller/orders" class="banner-btn ghost">订单管理</router-link>
                <router-link to="/seller/coupons" class="banner-btn ghost">优惠券管理</router-link>
                <router-link to="/seller/shop" class="banner-btn ghost">店铺资料</router-link>
                <router-link to="/profile" class="banner-btn ghost">个人资料</router-link>
            </div>
        </div>

        <div class="seller-tip" v-if="pageTip">{{ pageTip }}</div>

        <div class="seller-loading" v-if="!stats">加载中…</div>

        <template v-if="stats">
            <!-- 数据卡片 -->
            <div class="stat-grid">
                <div class="stat-card blue">
                    <div class="stat-label">有效销售额</div>
                    <div class="stat-value">¥{{ stats.salesAmount }}</div>
                    <div class="stat-sub">未退货订单共 {{ stats.salesCount }} 笔</div>
                </div>
                <div class="stat-card green">
                    <div class="stat-label">今日订单</div>
                    <div class="stat-value">{{ stats.todayOrders }}</div>
                    <div class="stat-sub">今日金额 ¥{{ stats.todayAmount }}</div>
                </div>
                <div class="stat-card orange">
                    <div class="stat-label">待发货</div>
                    <div class="stat-value">{{ stats.orders.pending }}</div>
                    <div class="stat-sub">需要尽快处理</div>
                </div>
                <div class="stat-card purple">
                    <div class="stat-label">退货申请</div>
                    <div class="stat-value">{{ stats.orders.return_pending }}</div>
                    <div class="stat-sub">等待卖家审核</div>
                </div>
                <div class="stat-card">
                    <div class="stat-label">商品总数</div>
                    <div class="stat-value">{{ stats.products.total }}</div>
                    <div class="stat-sub">在售 {{ stats.products.onSale }} · 已下架 {{ stats.products.offSale }}</div>
                </div>
                <div class="stat-card teal">
                    <div class="stat-label">店铺库存</div>
                    <div class="stat-value">{{ stats.products.totalStock }}</div>
                    <div class="stat-sub">件 · 每 {{ stockRefreshLabel }}自动刷新</div>
                </div>
                <div class="stat-card red">
                    <div class="stat-label">库存预警</div>
                    <div class="stat-value">{{ stats.products.lowStock }}</div>
                    <div class="stat-sub">在售且库存 ≤ 5 件</div>
                </div>
                <div class="stat-card blue">
                    <div class="stat-label">买家评价</div>
                    <div class="stat-value">{{ stats.reviewCount }}</div>
                    <div class="stat-sub">平均 {{ stats.reviewAvg }} 分</div>
                </div>
                <div class="stat-card red">
                    <div class="stat-label">退款金额</div>
                    <div class="stat-value">¥{{ stats.refundAmount }}</div>
                    <div class="stat-sub">已退货 {{ stats.refundCount }} 笔</div>
                </div>
            </div>

            <!-- 近 7 天订单趋势 -->
            <div class="seller-panel">
                <div class="seller-panel-head">
                    <h2>
                        近 7 天订单趋势
                        <span class="panel-sub">按订单创建日期统计，不含已退货订单</span>
                    </h2>
                    <div class="trend-total">7 日合计 <b>¥{{ trendTotalAmount }}</b> · {{ trendTotalCount }} 笔</div>
                </div>
                <div class="trend-chart">
                    <div class="trend-col" v-for="d in stats.trend" :key="d.date"
                         :title="d.date + '：' + d.count + ' 笔订单，金额 ¥' + d.amount">
                        <div class="trend-amount">¥{{ d.amount }}</div>
                        <div class="trend-bar-wrap">
                            <div class="trend-bar" :class="{ zero: !(d.amount > 0) }"
                                 :style="{ height: trendHeight(d.amount) }"></div>
                        </div>
                        <div class="trend-label">{{ d.label }}</div>
                        <div class="trend-count">{{ d.count }} 笔</div>
                    </div>
                </div>
            </div>

            <!-- 热销 / 滞销商品 -->
            <div class="rank-grid">
                <div class="seller-panel">
                    <div class="seller-panel-head">
                        <h2>热销商品 TOP5 <span class="panel-sub">按累计销量排序</span></h2>
                        <router-link to="/seller/products" class="seller-panel-more">商品管理 →</router-link>
                    </div>
                    <div class="seller-empty" v-if="!stats.hotProducts.length">还没有商品</div>
                    <div class="rank-row" v-for="(p, i) in stats.hotProducts" :key="'hot-' + p.id">
                        <span class="rank-no" :class="{ top: i < 3 }">{{ i + 1 }}</span>
                        <img :src="p.image" :alt="p.name" class="rank-thumb" loading="lazy">
                        <div class="rank-info">
                            <b>{{ p.name }}</b>
                            <small>库存 {{ p.stock }} 件 · 售价 ¥{{ p.cost }}</small>
                        </div>
                        <span class="rank-sales">销量 {{ p.sales }}</span>
                    </div>
                </div>
                <div class="seller-panel">
                    <div class="seller-panel-head">
                        <h2>滞销商品 <span class="panel-sub">销量最低的 5 件，可考虑促销</span></h2>
                    </div>
                    <div class="seller-empty" v-if="!stats.slowProducts.length">还没有商品</div>
                    <div class="rank-row" v-for="p in stats.slowProducts" :key="'slow-' + p.id">
                        <span class="rank-no gray">·</span>
                        <img :src="p.image" :alt="p.name" class="rank-thumb" loading="lazy">
                        <div class="rank-info">
                            <b>{{ p.name }}</b>
                            <small>库存 {{ p.stock }} 件 · 售价 ¥{{ p.cost }}</small>
                        </div>
                        <span class="rank-sales slow">销量 {{ p.sales }}</span>
                    </div>
                </div>
            </div>

            <!-- 低库存预警 -->
            <div class="seller-panel">
                <div class="seller-panel-head">
                    <h2>
                        低库存预警
                        <span class="panel-sub">在售且库存 ≤ 5 件的商品（共 {{ stats.lowStockList.length }} 件）</span>
                    </h2>
                    <router-link to="/seller/products" class="seller-panel-more">去补货 / 调整库存 →</router-link>
                </div>
                <div class="seller-empty" v-if="!stats.lowStockList.length">库存都很充足，暂无需要补货的商品</div>
                <div class="lowstock-list" v-else>
                    <div class="lowstock-item" v-for="p in stats.lowStockList" :key="'low-' + p.id">
                        <img :src="p.image" :alt="p.name" class="rank-thumb" loading="lazy">
                        <div class="rank-info">
                            <b>{{ p.name }}</b>
                            <small>{{ p.brand || '—' }} · {{ p.color }}</small>
                        </div>
                        <span class="stock-pill" :class="{ 'stock-low': p.stock > 0, 'stock-out': p.stock <= 0 }">
                            仅剩 {{ p.stock }} 件
                        </span>
                    </div>
                </div>
            </div>

            <!-- 店铺商品 -->
            <div class="seller-panel">
                <div class="seller-panel-head">
                    <h2>
                        店铺商品
                        <span class="panel-sub">
                            共 {{ stats.products.total }} 件 · 总库存 {{ stats.products.totalStock }} 件
                            <template v-if="stockUpdatedText"> · 库存每 {{ stockRefreshLabel }}刷新（上次 {{ stockUpdatedText }}）</template>
                        </span>
                    </h2>
                    <router-link to="/seller/products" class="seller-panel-more">
                        {{ stats.productList.length ? '管理商品 →' : '去添加商品 →' }}
                    </router-link>
                </div>
                <div class="seller-empty" v-if="!stats.productList.length">
                    店铺里还没有商品，<router-link to="/seller/products" class="empty-link">点击这里添加第一件商品</router-link>
                </div>
                <table class="seller-table" v-else>
                    <thead>
                        <tr>
                            <th style="width:64px">图片</th>
                            <th>商品</th>
                            <th style="width:100px">价格</th>
                            <th style="width:110px">库存</th>
                            <th style="width:80px">销量</th>
                            <th style="width:90px">状态</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="p in stats.productList" :key="p.id">
                            <td><img :src="p.image" class="prod-thumb"></td>
                            <td>
                                <div class="prod-name">{{ p.name }}</div>
                                <div class="prod-sub">{{ p.brand || '—' }} · {{ p.color }}</div>
                            </td>
                            <td class="money">¥{{ p.cost }}</td>
                            <td>
                                <span class="stock-pill"
                                      :class="{ 'stock-low': p.stock > 0 && p.stock <= 5, 'stock-out': p.stock <= 0 }">
                                    库存 {{ p.stock }} 件
                                </span>
                            </td>
                            <td>{{ p.sales }}</td>
                            <td>
                                <span class="status-badge" :class="p.status === 1 ? 'st-delivered' : 'st-returned'">
                                    {{ p.status === 1 ? '在售' : '已下架' }}
                                </span>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <!-- 最近订单 -->
            <div class="seller-panel">
                <div class="seller-panel-head">
                    <h2>最近订单</h2>
                    <router-link to="/seller/orders" class="seller-panel-more">查看全部 →</router-link>
                </div>
                <div class="seller-empty" v-if="!stats.recentOrders.length">还没有订单</div>
                <table class="seller-table" v-else>
                    <thead>
                        <tr>
                            <th>订单号</th>
                            <th>买家</th>
                            <th>商品</th>
                            <th>实付</th>
                            <th>状态</th>
                            <th>下单时间</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="order in stats.recentOrders" :key="order.id">
                            <td class="mono">{{ order.orderNo }}</td>
                            <td>{{ order.username }}</td>
                            <td>{{ firstItem(order) }}</td>
                            <td class="money">¥{{ order.payAmount }}</td>
                            <td>
                                <span class="status-badge" :class="'st-' + order.status">{{ statusText(order.status) }}</span>
                            </td>
                            <td class="muted">{{ order.createdAt }}</td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <!-- 买家评价 -->
            <div class="seller-panel">
                <div class="seller-panel-head">
                    <h2>
                        买家评价
                        <span class="panel-sub" v-if="stats.reviewCount">
                            平均 {{ stats.reviewAvg }} 分 · 共 {{ stats.reviewCount }} 条
                        </span>
                    </h2>
                </div>
                <div class="seller-empty" v-if="!stats.recentReviews.length">还没有买家评价，买家确认收货后可以对商品进行评价</div>
                <div class="review-row" v-for="r in stats.recentReviews" :key="r.id">
                    <div class="review-row-top">
                        <span class="review-row-user">{{ r.username }}</span>
                        <span class="review-row-stars">
                            <span v-for="n in 5" :key="n" :class="{ on: n <= r.rating }">★</span>
                        </span>
                        <span class="review-row-product">《{{ r.productName }}》</span>
                        <span class="review-row-time">{{ r.createdAt }}</span>
                    </div>
                    <div class="review-row-content">{{ r.content }}</div>
                </div>
            </div>
        </template>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../../api';
    import util from '../../util';
    export default {
        name: "seller-home",
        data(){
            return {
                stats: null,
                pageTip: '',
                timer: null
            }
        },
        computed: {
            username(){
                return this.$store.state.username || '';
            },
            shopName(){
                return this.$store.state.shopName || '';
            },
            stockRefreshSeconds(){
                return (this.stats && this.stats.stockRefreshSeconds) || this.$store.state.stockRefreshSeconds || 1200;
            },
            stockRefreshLabel(){
                return util.refreshLabel(this.stockRefreshSeconds);
            },
            stockUpdatedText(){
                const ts = Number(this.stats && this.stats.stockUpdatedAt) || 0;
                if(!ts) return '';
                const d = new Date(ts);
                const p = n => (n < 10 ? '0' + n : '' + n);
                return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
            },
            // 近 7 天趋势图：柱高按当日金额占最大值的比例计算
            trendMax(){
                const trend = (this.stats && this.stats.trend) || [];
                return Math.max.apply(null, [1].concat(trend.map(d => Number(d.amount) || 0)));
            },
            trendTotalAmount(){
                const trend = (this.stats && this.stats.trend) || [];
                const sum = trend.reduce((acc, d) => acc + (Number(d.amount) || 0), 0);
                return Math.round(sum * 100) / 100;
            },
            trendTotalCount(){
                const trend = (this.stats && this.stats.trend) || [];
                return trend.reduce((acc, d) => acc + (Number(d.count) || 0), 0);
            }
        },
        created(){
            this.fetchStats();
            // 每 5 秒刷新一次，订单状态（自动送达等）能及时反映
            this.timer = setInterval(() => this.fetchStats(true), 5000);
        },
        beforeDestroy(){
            if(this.timer) clearInterval(this.timer);
        },
        methods: {
            trendHeight(amount){
                const val = Number(amount) || 0;
                if(val <= 0) return '3%';
                return Math.max(8, Math.round(val / this.trendMax * 100)) + '%';
            },
            fetchStats(silent){
                api('/api/seller/stats').then(result => {
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        if(!silent) this.pageTip = result.data.message || '数据加载失败';
                        return;
                    }
                    this.stats = result.data;
                }).catch(() => {
                    if(!silent) this.pageTip = '网络异常，请确认后端服务已启动';
                });
            },
            firstItem(order){
                if(!order.items || !order.items.length) return '—';
                const first = order.items[0].name;
                return order.items.length > 1 ? first + ' 等 ' + order.itemCount + ' 件' : first + ' ×' + order.items[0].count;
            },
            statusText(status){
                if(status === 'pending_payment') return '待付款';
                if(status === 'pending') return '待发货';
                if(status === 'shipping') return '待收货';
                if(status === 'completed') return '已完成';
                if(status === 'cancelled') return '已取消';
                if(status === 'return_pending') return '退货审核中';
                if(status === 'returned') return '已退货';
                return status;
            }
        }
    }
</script>

<style scoped>
    .seller-page{
        margin: 24px;
    }
    .seller-banner{
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 24px 28px;
        background: linear-gradient(135deg, #2d8cf0 0%, #1f74d8 100%);
        border-radius: 12px;
        color: #fff;
        box-shadow: 0 10px 24px rgba(45,140,240,.25);
    }
    .seller-banner h1{
        font-size: 22px;
        font-weight: 600;
    }
    .seller-banner p{
        margin-top: 8px;
        font-size: 13px;
        opacity: .9;
    }
    .seller-banner-actions{
        display: flex;
        gap: 10px;
        flex-shrink: 0;
    }
    .banner-btn{
        padding: 9px 18px;
        font-size: 13px;
        color: #2d8cf0;
        background: #fff;
        border-radius: 8px;
        transition: opacity .18s;
    }
    .banner-btn:hover{
        opacity: .9;
    }
    .banner-btn.ghost{
        color: #fff;
        background: rgba(255,255,255,.16);
        border: 1px solid rgba(255,255,255,.4);
    }
    .seller-tip{
        margin-top: 16px;
        padding: 10px 14px;
        font-size: 13px;
        color: #8a5a00;
        background: #fff8e6;
        border: 1px solid #ffe2a8;
        border-radius: 6px;
    }
    .seller-loading{
        padding: 64px 0;
        text-align: center;
        color: #8b96a3;
    }
    .stat-grid{
        display: flex;
        flex-wrap: wrap;
        margin: 16px -8px 0;
    }
    .stat-card{
        width: calc(25% - 16px);
        box-sizing: border-box;
        margin: 8px;
        padding: 18px 20px;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 10px;
        border-top: 3px solid #c3ccd6;
    }
    .stat-card.blue{ border-top-color: #2d8cf0; }
    .stat-card.green{ border-top-color: #0f8a4d; }
    .stat-card.orange{ border-top-color: #f59e0b; }
    .stat-card.purple{ border-top-color: #7a4bb5; }
    .stat-card.red{ border-top-color: #f2352e; }
    .stat-card.teal{ border-top-color: #0d9488; }
    .stat-label{
        font-size: 13px;
        color: #7a8794;
    }
    .stat-value{
        margin-top: 8px;
        font-size: 26px;
        font-weight: 600;
        color: #1f2a37;
    }
    .stat-sub{
        margin-top: 6px;
        font-size: 12px;
        color: #9aa5b1;
    }
    .seller-panel{
        margin-top: 16px;
        padding: 20px 24px;
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 10px;
    }
    .seller-panel-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 14px;
    }
    .seller-panel-head h2{
        font-size: 16px;
        font-weight: 600;
        color: #1f2a37;
    }
    .seller-panel-more{
        font-size: 13px;
        color: #2d8cf0;
    }
    .panel-sub{
        margin-left: 8px;
        font-size: 12px;
        font-weight: 400;
        color: #9aa5b1;
    }
    .empty-link{
        color: #2d8cf0;
    }
    .prod-thumb{
        width: 48px;
        height: 48px;
        object-fit: contain;
        border: 1px solid #eef1f5;
        border-radius: 6px;
        background: #fafbfc;
    }
    .prod-name{
        color: #1f2a37;
        font-weight: 500;
    }
    .prod-sub{
        margin-top: 3px;
        font-size: 12px;
        color: #9aa5b1;
    }
    .stock-pill{
        display: inline-block;
        padding: 3px 9px;
        font-size: 12.5px;
        font-weight: 600;
        color: #0f8a4d;
        background: #eaf7f0;
        border: 1px solid #c9ecda;
        border-radius: 999px;
        white-space: nowrap;
    }
    .stock-pill.stock-low{
        color: #c2410c;
        background: #fff3e6;
        border-color: #ffd9b8;
    }
    .stock-pill.stock-out{
        color: #d92d20;
        background: #fef3f2;
        border-color: #fde2df;
    }
    .review-row{
        padding: 12px 0;
        border-bottom: 1px dashed #eef1f5;
    }
    .review-row:last-child{
        border-bottom: none;
    }
    .review-row-top{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        font-size: 13px;
    }
    .review-row-user{
        font-weight: 600;
        color: #1f2a37;
    }
    .review-row-stars span{
        color: #dfe4ea;
        font-size: 13px;
    }
    .review-row-stars span.on{
        color: #f59e0b;
    }
    .review-row-product{
        color: #5c6b77;
    }
    .review-row-time{
        margin-left: auto;
        font-size: 12px;
        color: #9aa5b1;
    }
    .review-row-content{
        margin-top: 6px;
        font-size: 13px;
        line-height: 1.7;
        color: #3c4854;
    }
    .seller-table{
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
    }
    .seller-table th{
        padding: 10px 12px;
        text-align: left;
        font-weight: 400;
        color: #7a8794;
        background: #f7f9fc;
        border-bottom: 1px solid #eef1f5;
        white-space: nowrap;
    }
    .seller-table td{
        padding: 12px;
        color: #3c4854;
        border-bottom: 1px solid #f1f4f8;
    }
    .seller-table tr:last-child td{
        border-bottom: none;
    }
    .mono{
        font-family: Consolas, Monaco, monospace;
        font-size: 12px;
    }
    .money{
        color: #f2352e;
    }
    .muted{
        color: #9aa5b1;
        font-size: 12px;
        white-space: nowrap;
    }
    .seller-empty{
        padding: 32px 0;
        text-align: center;
        color: #8b96a3;
    }
    .status-badge{
        display: inline-block;
        padding: 2px 10px;
        font-size: 12px;
        border-radius: 12px;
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
    /* 近 7 天趋势 */
    .trend-total{
        font-size: 12.5px;
        color: #8b96a3;
        white-space: nowrap;
    }
    .trend-total b{
        font-size: 15px;
        color: #e4393c;
    }
    .trend-chart{
        display: flex;
        align-items: flex-end;
        gap: 10px;
        padding: 6px 4px 0;
    }
    .trend-col{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
    }
    .trend-amount{
        font-size: 11.5px;
        color: #5c6b77;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 100%;
    }
    .trend-bar-wrap{
        display: flex;
        align-items: flex-end;
        width: 100%;
        max-width: 42px;
        height: 128px;
        margin: 6px 0;
        background: linear-gradient(180deg, #f7f9fc 0%, #f2f5f9 100%);
        border-radius: 8px 8px 4px 4px;
        overflow: hidden;
    }
    .trend-bar{
        width: 100%;
        background: linear-gradient(180deg, #4aa3ff 0%, #2d8cf0 100%);
        border-radius: 8px 8px 4px 4px;
        transition: height .35s ease;
    }
    .trend-bar.zero{
        background: #d5dde6;
    }
    .trend-label{
        font-size: 11.5px;
        color: #5c6b77;
        white-space: nowrap;
    }
    .trend-count{
        margin-top: 2px;
        font-size: 11px;
        color: #9aa5b1;
        white-space: nowrap;
    }
    /* 热销 / 滞销 */
    .rank-grid{
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
    }
    .rank-grid .seller-panel{
        margin-top: 16px;
        min-width: 0;
    }
    .rank-row{
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 0;
        border-bottom: 1px dashed #eef1f5;
    }
    .rank-row:last-child{ border-bottom: none; }
    .rank-no{
        flex: none;
        width: 22px;
        height: 22px;
        line-height: 22px;
        text-align: center;
        font-size: 12px;
        font-weight: 700;
        color: #8b96a3;
        background: #f1f4f8;
        border-radius: 6px;
    }
    .rank-no.top{
        color: #fff;
        background: linear-gradient(135deg, #ff9a3d, #f2550e);
    }
    .rank-no.gray{
        color: #b4bdc7;
        background: #f6f8fa;
    }
    .rank-thumb{
        flex: none;
        width: 40px;
        height: 40px;
        object-fit: contain;
        background: #fafbfc;
        border: 1px solid #eef1f5;
        border-radius: 6px;
    }
    .rank-info{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .rank-info b{
        font-size: 13px;
        font-weight: 500;
        color: #1f2a37;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .rank-info small{
        font-size: 11.5px;
        color: #9aa5b1;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .rank-sales{
        flex: none;
        font-size: 12px;
        font-weight: 600;
        color: #0f8a4d;
        white-space: nowrap;
    }
    .rank-sales.slow{ color: #b26a00; }
    .lowstock-list{
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 4px 22px;
    }
    .lowstock-item{
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 0;
        border-bottom: 1px dashed #eef1f5;
    }
    @media (max-width: 900px){
        .stat-card{ width: calc(50% - 16px); }
        .seller-banner{ flex-direction: column; align-items: flex-start; }
        .seller-banner-actions{ margin-top: 14px; flex-wrap: wrap; }
        .rank-grid{ grid-template-columns: 1fr; gap: 0; }
        .lowstock-list{ grid-template-columns: 1fr; }
        .trend-chart{ gap: 4px; }
        .trend-amount{ font-size: 10px; }
    }
</style>
