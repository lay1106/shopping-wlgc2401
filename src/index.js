import Vue from 'vue';
import VueRouter from 'vue-router';
import Routers from './router';
import Vuex from 'vuex';
import App from './app.vue';
import './style.css';
import util from './util';
import { api } from './api';
Vue.use(VueRouter);
Vue.use(Vuex);

//路由配置
const RouterConfig = {
    //使用H5 history模式
    mode: 'history',
    routes: Routers
};

const router = new VueRouter(RouterConfig);

//跳转前：设置标题 + 登录 / 角色校验
router.beforeEach((to, from, next) => {
    window.document.title = (to.meta && to.meta.title) || '电商网站';
    const loginStatus = !!window.localStorage.getItem('loginStatus');
    const role = window.localStorage.getItem('role') || 'buyer';

    // 登录页本身不拦截
    if (to.path.indexOf('/login') === 0) {
        next();
        return;
    }
    // 未登录先去登录页
    if (!loginStatus) {
        next('/login/login');
        return;
    }
    // 角色不符时跳回自己的首页：买家 -> 商品列表，卖家 -> 卖家工作台
    const needRole = to.meta && to.meta.role;
    if (needRole && needRole !== role) {
        next(role === 'seller' ? '/seller' : '/home');
        return;
    }
    next();
});
//跳转后设置scroll为原点
router.afterEach((to, from, next) => {
    window.scrollTo(0, 0);
});

/* --------------------------- 购物车本地持久化 --------------------------- */
// 按账号存到 localStorage，刷新页面 / 重新登录后购物车还在
function loadCart(username){
    if (!username) return [];
    try {
        const raw = JSON.parse(window.localStorage.getItem('cart:' + username) || '[]');
        return Array.isArray(raw) ? raw : [];
    } catch (e) {
        return [];
    }
}

function saveCart(state){
    if (!state.username) return;
    window.localStorage.setItem('cart:' + state.username, JSON.stringify(state.cartList));
}

function stockOf(state, id){
    const product = state.productList.find(item => item.id === id);
    return product ? Number(product.stock) : 0;
}

/* --------------------------- 商品对比本地持久化 --------------------------- */
// 对比栏最多放 4 件商品，同样按账号存到 localStorage
const COMPARE_LIMIT = 4;

function loadCompare(username){
    if (!username) return [];
    try {
        const raw = JSON.parse(window.localStorage.getItem('compare:' + username) || '[]');
        return Array.isArray(raw) ? raw.map(Number).filter(Number.isFinite).slice(0, COMPARE_LIMIT) : [];
    } catch (e) {
        return [];
    }
}

function saveCompare(state){
    if (!state.username) return;
    window.localStorage.setItem('compare:' + state.username, JSON.stringify(state.compareIds));
}

const savedUsername = window.localStorage.getItem('username');

//配置Vuex状态管理
const store = new Vuex.Store({
    state: {
        //商品列表信息（从服务端加载）
        productList: [],
        //商品列表是否已经请求过（用于显示「加载中」）
        productLoaded: false,
        //购物车数据，数组形式，数据元素为对象（商品id，购买数量count）
        cartList: loadCart(savedUsername),
        //当前用户账号
        username: savedUsername,
        //当前用户角色：buyer 买家 / seller 卖家
        role: window.localStorage.getItem('role') || '',
        //当前卖家的店铺名（买家为空）
        shopName: window.localStorage.getItem('shopName') || '',
        //登录 token（请求接口时放在请求头 X-Token）
        token: window.localStorage.getItem('token') || '',
        //当前用户头像地址（个人中心 / 顶栏展示，资料页修改后同步）
        avatar: window.localStorage.getItem('avatar') || '',
        //登录状态
        loginStatus: !!window.localStorage.getItem('loginStatus'),
        //库存自动刷新信息（服务端定时随机刷新库存，前端跟着轮询）
        stockUpdatedAt: 0,
        stockRefreshSeconds: 1200,
        //商品对比栏（最多 4 件商品 id）
        compareIds: loadCompare(savedUsername),
        //未读咨询/售后消息数（顶部导航红点）
        msgUnread: 0
    },
    getters: {
        //品牌、颜色筛选
        brands: state => {
            const brands = state.productList.map(item => item.brand);
            return util.getFilterArray(brands);
        },
        colors: state => {
            const colors = state.productList.map(item => item.color);
            return util.getFilterArray(colors);
        },
        //店铺列表（按商品列表顺序去重，空店铺名不显示）
        shops: state => {
            const shops = state.productList.map(item => item.shopName || '').filter(name => !!name);
            return util.getFilterArray(shops);
        },
        //当前购物车所属店铺（一个购物车只能放同一家店铺的商品）
        cartSeller: state => {
            for (const item of state.cartList) {
                const product = state.productList.find(p => p.id === item.id);
                if (product && product.seller) return product.seller;
            }
            return '';
        }
    },
    //mutations只能以同步方式
    mutations: {
        //设置商品列表
        setProductList(state, data){
            state.productList = data;
            state.productLoaded = true;
        },
        //记录库存最近一次刷新时间与刷新间隔
        setStockMeta(state, meta){
            if(!meta) return;
            if(meta.stockUpdatedAt) state.stockUpdatedAt = Number(meta.stockUpdatedAt);
            if(meta.stockRefreshSeconds) state.stockRefreshSeconds = Math.max(5, Number(meta.stockRefreshSeconds));
        },
        //添加购物车（数量不能超过库存；购物车只允许放同一家店铺的商品）
        addCart(state, id){
            const target = state.productList.find(item => item.id === id);
            if (!target) return;
            const stock = stockOf(state, id);
            if (stock <= 0) return;
            // 检查购物车里已有的商品是否属于其他店铺
            let cartSeller = '';
            for (const item of state.cartList) {
                const p = state.productList.find(x => x.id === item.id);
                if (p && p.seller) { cartSeller = p.seller; break; }
            }
            if (cartSeller && target.seller && cartSeller !== target.seller) return;
            const isAdded = state.cartList.find(item => item.id === id);
            if(isAdded){
                if (isAdded.count >= stock) return;
                isAdded.count++;
            }else{
                state.cartList.push({
                    id: id,
                    count: 1
                })
            }
            saveCart(state);
        },
        //修改购物车商品数量（最少 1，最多不超过库存）
        editCartCount(state, payload){
            const product = state.cartList.find(item => item.id === payload.id);
            if (!product) return;
            const stock = stockOf(state, payload.id);
            const next = product.count + payload.count;
            if (next < 1) return;
            product.count = Math.min(next, stock > 0 ? stock : next);
            saveCart(state);
        },
        //删除购物车商品
        deleteCart(state, id){
            const index = state.cartList.findIndex(item => item.id === id);
            if (index > -1) state.cartList.splice(index, 1);
            saveCart(state);
        },
        //清空购物车
        emptyCart(state){
            state.cartList = [];
            saveCart(state);
        },
        getUser(state, username){
            state.username = username;
        },
        getLoginStatus(state, flag){
            state.loginStatus = flag;
        },
        getShopName(state, name){
            state.shopName = name || '';
        },
        // 加入 / 移出对比栏（满 4 件后不再加入）
        toggleCompare(state, id){
            const pid = Number(id);
            if (!Number.isFinite(pid)) return;
            const idx = state.compareIds.indexOf(pid);
            if (idx > -1) {
                state.compareIds.splice(idx, 1);
            } else if (state.compareIds.length < COMPARE_LIMIT) {
                state.compareIds.push(pid);
            } else {
                return;
            }
            saveCompare(state);
        },
        removeCompare(state, id){
            const idx = state.compareIds.indexOf(Number(id));
            if (idx > -1) {
                state.compareIds.splice(idx, 1);
                saveCompare(state);
            }
        },
        clearCompare(state){
            state.compareIds = [];
            saveCompare(state);
        }
        ,setMsgUnread(state, n){
            state.msgUnread = Math.max(0, Number(n) || 0);
        },
        setAvatar(state, url){
            state.avatar = url || '';
            if (url) window.localStorage.setItem('avatar', url);
            else window.localStorage.removeItem('avatar');
        }
    },
    actions: {
        //异步请求服务端全量在售商品（供购物车 / 对比 / 搜索建议 / 首页模块使用）
        // 注意：商品列表页的搜索、筛选、排序与分页走后端 /api/products?keyword=&page=&pageSize=
        getProductList(context){
            return api('/api/products/all')
                .then(res => {
                    if(res && res.ok && res.data){
                        context.commit('setProductList', res.data.products || []);
                        context.commit('setStockMeta', res.data);
                    }
                    return context.state.productList;
                })
                .catch(() => {
                    // 轮询失败时保留已有商品，避免页面闪成空列表
                    if(!context.state.productLoaded){
                        context.commit('setProductList', []);
                    }
                    return context.state.productList;
                });
        }
    }
});
const app = new Vue({
    el: '#app',
    router,
    store,
    render: h => {
        return h(App)
    }
})
