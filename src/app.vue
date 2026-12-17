<template>
    <div>
        <div class="header" v-if="show">
            <!-- 卖家导航 -->
            <template v-if="isSeller">
                <router-link to="/seller"
                             class="header-title">卖家中心</router-link>
                <div class="header-menu">
                    <router-link to="/seller/products"
                                 class="header-menu-cart">商品管理</router-link>
                </div>
                <div class="header-menu">
                    <router-link to="/seller/orders"
                                 class="header-menu-cart">订单管理</router-link>
                </div>
                <div class="header-menu">
                    <router-link to="/seller/coupons"
                                 class="header-menu-cart">优惠券管理</router-link>
                </div>
                <div class="header-menu">
                    <router-link to="/seller/site"
                                 class="header-menu-cart">运营配置</router-link>
                </div>
                <div class="header-menu">
                    <router-link to="/seller/shop"
                                 class="header-menu-cart">店铺资料</router-link>
                </div>
                <div class="header-menu">
                    <router-link to="/seller/messages"
                                 class="header-menu-cart">消息中心<span class="header-msg-badge" v-if="msgUnread">{{ msgUnread > 99 ? '99+' : msgUnread }}</span></router-link>
                </div>
                <div class="header-menu">
                    <router-link to="/seller/logs"
                                 class="header-menu-cart">操作日志</router-link>
                </div>
                <div class="header-menu">
                    <router-link to="/profile"
                                 class="header-menu-cart">{{shopName || user}}（卖家 · 资料）</router-link>
                </div>
                <div class="header-menu">
                    <router-link to="/login/logout"
                                 class="header-menu-cart">退出登录</router-link>
                </div>
            </template>
            <!-- 买家导航 -->
            <template v-else>
                <router-link to="/home"
                             class="header-title">好物集市</router-link>
                <div class="header-menu hide-mobile">
                    <router-link to="/list"
                                 class="header-menu-cart">全部商品</router-link>
                </div>
                <div class="header-menu hide-mobile">
                    <router-link to="/coupons"
                                 class="header-menu-cart">领券中心</router-link>
                </div>
                <div class="header-menu">
                    <router-link to="/cart"
                                 class="header-menu-cart">
                        购物车
                        <span v-if="cartList.length">{{cartList.length}}</span>
                    </router-link>
                </div>
                <div class="header-menu hide-mobile">
                    <router-link to="/orders"
                                 class="header-menu-cart">
                        我的订单
                    </router-link>
                </div>
                <div class="header-menu hide-mobile">
                    <router-link to="/messages"
                                 class="header-menu-cart">
                        我的咨询<span class="header-msg-badge" v-if="msgUnread">{{ msgUnread > 99 ? '99+' : msgUnread }}</span>
                    </router-link>
                </div>
                <div class="header-menu hide-mobile">
                    <router-link to="/mine"
                                 class="header-menu-cart">{{user}}</router-link>
                </div>
                <div class="header-menu">
                    <router-link to="/login/logout"
                                 class="header-menu-cart">
                        退出登录
                    </router-link>
                </div>
            </template>
        </div>
        <!-- 挂载所有路由 -->
        <div class="app-body" :class="{ 'with-tabbar': showTabbar }">
            <router-view></router-view>
        </div>

        <!-- 移动端底部导航（仅买家端） -->
        <nav class="mobile-tabbar" v-if="showTabbar">
            <router-link to="/home" class="tab-item" :class="{ on: isTabOn('home') }">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
                     stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 10.5L12 3l9 7.5"></path>
                    <path d="M5.5 9.5V20h13V9.5"></path>
                    <path d="M9.5 20v-5.5h5V20"></path>
                </svg>
                <span class="tab-label">首页</span>
            </router-link>
            <router-link to="/list" class="tab-item" :class="{ on: isTabOn('list') }">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
                     stroke-linecap="round" stroke-linejoin="round">
                    <rect x="4" y="4" width="6.5" height="6.5" rx="1.6"></rect>
                    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"></rect>
                    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"></rect>
                    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"></rect>
                </svg>
                <span class="tab-label">分类</span>
            </router-link>
            <router-link to="/cart" class="tab-item" :class="{ on: isTabOn('cart') }">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
                     stroke-linecap="round" stroke-linejoin="round">
                    <path d="M2.5 3.5h2.8l2.3 11.2h11.2l2-8H6.2"></path>
                    <circle cx="9" cy="20" r="1.4"></circle>
                    <circle cx="18" cy="20" r="1.4"></circle>
                </svg>
                <span class="tab-label">购物车</span>
                <span class="tab-badge" v-if="cartCount">{{ cartCount }}</span>
            </router-link>
            <router-link to="/mine" class="tab-item" :class="{ on: isTabOn('mine') }">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
                     stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="8" r="4"></circle>
                    <path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6"></path>
                </svg>
                <span class="tab-label">我的</span>
            </router-link>
        </nav>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from './api';
    export default {
        data(){
            return {
                msgTimer: null
            }
        },
        computed: {
            user(){
                return this.$store.state.username || '';
            },
            shopName(){
                return this.$store.state.shopName || '';
            },
            cartList(){
                return this.$store.state.cartList;
            },
            isSeller(){
                return this.$store.state.role === 'seller';
            },
            show(){
                return this.$store.state.loginStatus;
            },
            // 移动端底部导航只在买家端显示
            showTabbar(){
                return this.show && !this.isSeller;
            },
            // 未读咨询/售后消息数（顶部导航红点）
            msgUnread(){
                return this.$store.state.msgUnread || 0;
            },
            cartCount(){
                return this.cartList.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
            },
            // 买家端需要跟随服务端定时刷新库存
            shouldPollStock(){
                return this.show && !this.isSeller;
            }
        },
        watch: {
            shouldPollStock(){
                this.restartStockPolling();
            },
            show(){
                this.restartMsgPolling();
            },
            isSeller(){
                this.restartMsgPolling();
            }
        },
        mounted(){
            this.restartStockPolling();
            this.restartMsgPolling();
            document.addEventListener('visibilitychange', this.handleVisibility);
            window.addEventListener('wb-msg-updated', this.refreshUnread);
        },
        beforeDestroy(){
            if(this.stockTimer) clearInterval(this.stockTimer);
            this.stockTimer = null;
            if(this.msgTimer) clearInterval(this.msgTimer);
            this.msgTimer = null;
            document.removeEventListener('visibilitychange', this.handleVisibility);
            window.removeEventListener('wb-msg-updated', this.refreshUnread);
        },
        methods: {
            // 未读咨询消息：登录后立即查询，并每 15 秒轮询一次；聊天已读/发送后也会触发刷新
            restartMsgPolling(){
                if(this.msgTimer) clearInterval(this.msgTimer);
                this.msgTimer = null;
                if(!this.show){
                    this.$store.commit('setMsgUnread', 0);
                    return;
                }
                this.refreshUnread();
                this.msgTimer = setInterval(() => {
                    if(document.hidden) return;
                    this.refreshUnread();
                }, 15000);
            },
            refreshUnread(){
                if(!this.$store.state.loginStatus){
                    this.$store.commit('setMsgUnread', 0);
                    return;
                }
                api('/api/messages/unread').then(result => {
                    if(handleUnauthorized(result)) return;
                    if(result.ok) this.$store.commit('setMsgUnread', result.data.unread || 0);
                }).catch(() => {});
            },
            // 按服务端下发的刷新间隔轮询商品列表，库存变化后各页面自动更新
            restartStockPolling(){
                if(this.stockTimer) clearInterval(this.stockTimer);
                this.stockTimer = null;
                if(!this.shouldPollStock) return;
                const seconds = Math.max(5, Number(this.$store.state.stockRefreshSeconds) || 1200);
                // 按刷新间隔的约 1/4 轮询，10~60 秒一次；库存刷新后能及时反映到页面，也不至于请求过密
                const pollSeconds = Math.max(10, Math.min(60, Math.floor(seconds / 4) || 10));
                this.stockTimer = setInterval(() => {
                    if(document.hidden) return;
                    this.$store.dispatch('getProductList');
                }, pollSeconds * 1000);
            },
            // 从后台切回页面时立即同步一次库存
            handleVisibility(){
                if(!document.hidden){
                    if(this.shouldPollStock) this.$store.dispatch('getProductList');
                    this.refreshUnread();
                }
            },
            isTabOn(tab){
                const path = this.$route.path || '';
                if(tab === 'home') return path === '/home';
                if(tab === 'list') return path === '/list' || path.indexOf('/product/') === 0;
                if(tab === 'cart') return path === '/cart';
                if(tab === 'mine') return path === '/mine' || path === '/orders' || path === '/coupons';
                return false;
            }
        }
    }
</script>

<style scoped>

</style>
