<template>
    <div class="mine-page">
        <!-- 用户信息卡 -->
        <div class="mine-card">
            <div class="mine-avatar">
                <img v-if="avatar" :src="avatar" alt="头像">
                <template v-else>{{ avatarText }}</template>
            </div>
            <div class="mine-info">
                <h1>{{ username }}</h1>
                <p><span class="mine-role">买家</span> {{ profileLine }}</p>
            </div>
            <router-link to="/profile" class="mine-edit-btn">编辑资料</router-link>
        </div>

        <!-- 数据概览 -->
        <div class="mine-stats">
            <router-link to="/orders" class="mine-stat">
                <b>{{ orderCount }}</b>
                <span>全部订单</span>
            </router-link>
            <router-link to="/orders" class="mine-stat">
                <b>{{ activeOrderCount }}</b>
                <span>进行中订单</span>
            </router-link>
            <router-link to="/cart" class="mine-stat">
                <b>{{ cartCount }}</b>
                <span>购物车件数</span>
            </router-link>
            <router-link to="/coupons" class="mine-stat">
                <b>{{ couponCount }}</b>
                <span>可用优惠券</span>
            </router-link>
        </div>

        <!-- 功能入口 -->
        <div class="mine-menu">
            <router-link to="/profile" class="mine-menu-item">
                <span class="mine-menu-icon" style="background: #eef6ff">👤</span>
                <div class="mine-menu-text">
                    <b>个人资料</b>
                    <small>修改头像、邮箱、手机号与登录密码</small>
                </div>
                <i>›</i>
            </router-link>
            <router-link to="/orders" class="mine-menu-item">
                <span class="mine-menu-icon" style="background: #e8f3ff">📦</span>
                <div class="mine-menu-text">
                    <b>我的订单 <em class="mine-menu-badge" v-if="pendingConfirmCount > 0">待确认收货 {{ pendingConfirmCount }}</em></b>
                    <small>查看物流时间线、确认收货、评价晒图与退货进度</small>
                </div>
                <i>›</i>
            </router-link>
            <router-link to="/messages" class="mine-menu-item">
                <span class="mine-menu-icon" style="background: #eef6ff">💬</span>
                <div class="mine-menu-text">
                    <b>我的咨询 <em class="mine-menu-badge" v-if="msgUnread > 0">{{ msgUnread > 99 ? '99+' : msgUnread }} 条未读</em></b>
                    <small>{{ msgUnread > 0
                        ? '卖家已回复，点击查看并继续沟通'
                        : (msgCount ? '已发起 ' + msgCount + ' 个会话，可继续追问商品或售后' : '购买前咨询商品，购买后联系卖家处理发货与退货') }}</small>
                </div>
                <i>›</i>
            </router-link>
            <router-link to="/coupons" class="mine-menu-item">
                <span class="mine-menu-icon" style="background: #fff2e6">🎫</span>
                <div class="mine-menu-text">
                    <b>领券中心</b>
                    <small>平台券 + 店铺专享券，下单更划算</small>
                </div>
                <i>›</i>
            </router-link>
            <router-link to="/favorites" class="mine-menu-item">
                <span class="mine-menu-icon" style="background: #fff0f0">♡</span>
                <div class="mine-menu-text">
                    <b>我的收藏</b>
                    <small>{{ favCount ? '已收藏 ' + favCount + ' 件商品，降价特惠一目了然' : '还没有收藏商品，去商品详情页点收藏' }}</small>
                </div>
                <i>›</i>
            </router-link>
            <router-link to="/compare" class="mine-menu-item">
                <span class="mine-menu-icon" style="background: #f0edff">⇄</span>
                <div class="mine-menu-text">
                    <b>商品对比</b>
                    <small>{{ compareCount ? '对比栏已有 ' + compareCount + ' 件商品' : '最多选 4 件商品，参数价格一眼看清' }}</small>
                </div>
                <i>›</i>
            </router-link>
            <router-link to="/addresses" class="mine-menu-item">
                <span class="mine-menu-icon" style="background: #e8f7f4">📍</span>
                <div class="mine-menu-text">
                    <b>收货地址</b>
                    <small>{{ addressCount ? '已保存 ' + addressCount + ' 个收货地址，可设默认' : '添加常用收货地址，下单时直接选用' }}</small>
                </div>
                <i>›</i>
            </router-link>
            <router-link to="/cart" class="mine-menu-item">
                <span class="mine-menu-icon" style="background: #eaf7f0">🛒</span>
                <div class="mine-menu-text">
                    <b>购物车</b>
                    <small>已选 {{ cartCount }} 件商品</small>
                </div>
                <i>›</i>
            </router-link>
            <router-link to="/list" class="mine-menu-item">
                <span class="mine-menu-icon" style="background: #f0edff">🧭</span>
                <div class="mine-menu-text">
                    <b>去逛逛</b>
                    <small>浏览全部商品，按店铺 / 价格筛选</small>
                </div>
                <i>›</i>
            </router-link>
            <router-link to="/login/logout" class="mine-menu-item">
                <span class="mine-menu-icon" style="background: #fdeeee">🚪</span>
                <div class="mine-menu-text">
                    <b>退出登录</b>
                    <small>切换账号或重新登录</small>
                </div>
                <i>›</i>
            </router-link>
        </div>

        <p class="mine-foot">好物集市 · 三店直营 · 校园精选</p>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../api';

    export default {
        name: 'mine',
        data(){
            return {
                orderCount: 0,
                activeOrderCount: 0,
                couponCount: 0,
                pendingConfirmCount: 0,
                favCount: 0,
                addressCount: 0,
                msgCount: 0,
                email: '',
                phone: ''
            };
        },
        computed: {
            username(){
                return this.$store.state.username || '';
            },
            compareCount(){
                return (this.$store.state.compareIds || []).length;
            },
            msgUnread(){
                return this.$store.state.msgUnread || 0;
            },
            avatar(){
                return this.$store.state.avatar || '';
            },
            avatarText(){
                return (this.username || '好').slice(0, 1).toUpperCase();
            },
            profileLine(){
                if(this.email) return '邮箱：' + this.email;
                if(this.phone) return '手机：' + this.phone;
                return '好物集市会员 · 三店直营';
            },
            cartCount(){
                return this.$store.state.cartList.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
            }
        },
        created(){
            this.loadData();
            this.loadProfile();
        },
        methods: {
            loadProfile(){
                api('/api/me').then(result => {
                    if(handleUnauthorized(result)) return;
                    if(!result.ok) return;
                    const user = result.data.user || {};
                    this.email = user.email || '';
                    this.phone = user.phone || '';
                    this.$store.commit('setAvatar', user.avatar || '');
                }).catch(() => {});
            },
            loadData(){
                if(!this.$store.state.productLoaded){
                    this.$store.dispatch('getProductList');
                }
                Promise.all([
                    api('/api/orders').catch(() => null),
                    api('/api/coupons').catch(() => null),
                    api('/api/favorites').catch(() => null),
                    api('/api/addresses').catch(() => null),
                    api('/api/conversations').catch(() => null)
                ]).then(([orderRes, couponRes, favRes, addrRes, msgRes]) => {
                    if(orderRes){
                        if(handleUnauthorized(orderRes)) return;
                        if(orderRes.ok){
                            const orders = orderRes.data.orders || [];
                            this.orderCount = orders.length;
                            this.activeOrderCount = orders.filter(o =>
                                o.status === 'pending_payment' || o.status === 'pending' || o.status === 'shipping' || o.status === 'return_pending'
                            ).length;
                            this.pendingConfirmCount = Number(orderRes.data.pendingConfirmCount)
                                || orders.filter(o => o.status === 'shipping' && o.arrived && !o.confirmedAt).length;
                        }
                    }
                    if(couponRes && couponRes.ok){
                        this.couponCount = (couponRes.data.coupons || []).filter(c => c.claimed && !c.used && !c.expired).length;
                    }
                    if(favRes && favRes.ok){
                        this.favCount = (favRes.data.products || []).length;
                    }
                    if(addrRes && addrRes.ok){
                        this.addressCount = (addrRes.data.addresses || []).length;
                    }
                    if(msgRes && msgRes.ok){
                        const list = msgRes.data.conversations || [];
                        this.msgCount = list.length;
                        this.$store.commit('setMsgUnread', msgRes.data.unread || 0);
                    }
                });
            }
        }
    };
</script>

<style scoped>
    .mine-page{
        max-width: 720px;
        margin: 0 auto;
        padding: 24px 16px 48px;
    }
    .mine-card{
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 22px 24px;
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0 0%, #4aa3ff 60%, #7cc4ff 100%);
        border-radius: 18px;
        box-shadow: 0 12px 28px rgba(45, 140, 240, .22);
    }
    .mine-avatar{
        flex: none;
        width: 58px;
        height: 58px;
        line-height: 58px;
        text-align: center;
        font-size: 24px;
        font-weight: 800;
        color: #2d8cf0;
        background: #fff;
        border-radius: 50%;
        box-shadow: 0 6px 14px rgba(16, 80, 160, .18);
    }
    .mine-avatar{
        overflow: hidden;
    }
    .mine-avatar img{
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .mine-edit-btn{
        flex: none;
        margin-left: auto;
        padding: 6px 13px;
        font-size: 12px;
        color: #2d8cf0;
        background: #fff;
        border-radius: 999px;
        white-space: nowrap;
    }
    .mine-edit-btn:hover{
        background: #eef6ff;
    }
    .mine-info{
        min-width: 0;
    }
    .mine-info h1{
        font-size: 20px;
        font-weight: 700;
        letter-spacing: .4px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .mine-info p{
        display: flex;
        align-items: center;
        gap: 7px;
        margin-top: 6px;
        font-size: 12.5px;
        opacity: .92;
    }
    .mine-role{
        padding: 1px 8px;
        font-size: 11px;
        color: #2d8cf0;
        background: #fff;
        border-radius: 999px;
    }
    .mine-stats{
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
        margin-top: 14px;
        padding: 16px 10px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
        box-shadow: 0 2px 10px rgba(31, 42, 55, .03);
    }
    .mine-stat{
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        padding: 4px 2px;
        border-radius: 10px;
        transition: background .16s;
    }
    .mine-stat:hover{
        background: #f5faff;
    }
    .mine-stat b{
        font-size: 20px;
        font-weight: 700;
        color: #2d8cf0;
        line-height: 1.2;
    }
    .mine-stat span{
        font-size: 11.5px;
        color: #8b96a3;
        white-space: nowrap;
    }
    .mine-menu{
        margin-top: 14px;
        padding: 4px 16px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
        box-shadow: 0 2px 10px rgba(31, 42, 55, .03);
    }
    .mine-menu-item{
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px 4px;
        border-bottom: 1px solid #f2f5f9;
        transition: background .16s;
    }
    .mine-menu-item:last-child{
        border-bottom: none;
    }
    .mine-menu-item:hover{
        background: #fafcff;
    }
    .mine-menu-icon{
        flex: none;
        width: 38px;
        height: 38px;
        line-height: 38px;
        text-align: center;
        font-size: 17px;
        border-radius: 11px;
    }
    .mine-menu-text{
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
    }
    .mine-menu-text b{
        font-size: 14px;
        font-weight: 600;
        color: #1f2a37;
    }
    .mine-menu-text small{
        font-size: 11.5px;
        color: #9aa5b1;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .mine-menu-item i{
        flex: none;
        font-size: 20px;
        font-style: normal;
        color: #c3ccd6;
    }
    .mine-menu-text b{
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
    }
    .mine-menu-badge{
        padding: 1px 8px;
        font-size: 11px;
        font-style: normal;
        font-weight: 600;
        color: #e85510;
        background: #fff2e6;
        border-radius: 999px;
    }
    .mine-foot{
        margin-top: 22px;
        font-size: 12px;
        text-align: center;
        color: #b4bdc7;
    }
    @media (max-width: 720px){
        .mine-page{
            padding: 14px 12px 36px;
        }
        .mine-card{
            padding: 18px;
        }
        .mine-avatar{
            width: 52px;
            height: 52px;
            line-height: 52px;
            font-size: 21px;
        }
        .mine-info h1{
            font-size: 18px;
        }
        .mine-stats{
            padding: 14px 6px;
        }
        .mine-stat b{
            font-size: 18px;
        }
        .mine-stat span{
            font-size: 11px;
        }
    }
</style>
