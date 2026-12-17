//路由配置
// meta.role: 该页面只允许哪个角色访问（buyer 买家 / seller 卖家）
function homePath(){
    const loginStatus = !!window.localStorage.getItem('loginStatus');
    if (!loginStatus) return '/login/login';
    return window.localStorage.getItem('role') === 'seller' ? '/seller' : '/home';
}

const routers = [
    {
        path: '/',
        redirect: () => homePath()
    },
    /* ------------------------------ 买家端 ------------------------------ */
    {
        path: '/home',
        meta: {
            title: '首页',
            role: 'buyer'
        },
        component: (resolve) => require(['./views/home.vue'], resolve)
    },
    {
        path: '/list',
        meta: {
            title: '商品列表',
            role: 'buyer'
        },
        component: (resolve) => require(['./views/list.vue'], resolve)
    },
    {
        path: '/product/:id',
        meta: {
            title: '商品详情',
            role: 'buyer'
        },
        component: (resolve) => require(['./views/product.vue'], resolve)
    },
    {
        path: '/cart',
        meta: {
            title: '购物车',
            role: 'buyer'
        },
        component: (resolve) => require(['./views/cart.vue'], resolve)
    },
    {
        path: '/orders',
        meta: {
            title: '我的订单',
            role: 'buyer'
        },
        component: (resolve) => require(['./views/orders.vue'], resolve)
    },
    {
        path: '/coupons',
        meta: {
            title: '领券中心',
            role: 'buyer'
        },
        component: (resolve) => require(['./views/coupons.vue'], resolve)
    },
    {
        path: '/mine',
        meta: {
            title: '个人中心',
            role: 'buyer'
        },
        component: (resolve) => require(['./views/mine.vue'], resolve)
    },
    {
        path: '/checkout',
        meta: {
            title: '确认订单',
            role: 'buyer'
        },
        component: (resolve) => require(['./views/checkout.vue'], resolve)
    },
    {
        path: '/favorites',
        meta: {
            title: '我的收藏',
            role: 'buyer'
        },
        component: (resolve) => require(['./views/favorites.vue'], resolve)
    },
    {
        path: '/compare',
        meta: {
            title: '商品对比',
            role: 'buyer'
        },
        component: (resolve) => require(['./views/compare.vue'], resolve)
    },
    {
        path: '/addresses',
        meta: {
            title: '收货地址',
            role: 'buyer'
        },
        component: (resolve) => require(['./views/addresses.vue'], resolve)
    },
    {
        path: '/messages',
        meta: {
            title: '我的咨询',
            role: 'buyer'
        },
        component: (resolve) => require(['./views/messages.vue'], resolve)
    },
    /* ------------------------------ 卖家端 ------------------------------ */
    {
        path: '/seller',
        meta: {
            title: '卖家工作台',
            role: 'seller'
        },
        component: (resolve) => require(['./views/seller/home.vue'], resolve)
    },
    {
        path: '/seller/products',
        meta: {
            title: '商品管理',
            role: 'seller'
        },
        component: (resolve) => require(['./views/seller/products.vue'], resolve)
    },
    {
        path: '/seller/orders',
        meta: {
            title: '订单管理',
            role: 'seller'
        },
        component: (resolve) => require(['./views/seller/orders.vue'], resolve)
    },
    {
        path: '/seller/coupons',
        meta: {
            title: '优惠券管理',
            role: 'seller'
        },
        component: (resolve) => require(['./views/seller/coupons.vue'], resolve)
    },
    {
        path: '/seller/site',
        meta: {
            title: '运营配置',
            role: 'seller'
        },
        component: (resolve) => require(['./views/seller/site.vue'], resolve)
    },
    {
        path: '/seller/messages',
        meta: {
            title: '消息中心',
            role: 'seller'
        },
        component: (resolve) => require(['./views/seller/messages.vue'], resolve)
    },
    {
        path: '/seller/shop',
        meta: {
            title: '店铺资料',
            role: 'seller'
        },
        component: (resolve) => require(['./views/seller/shop.vue'], resolve)
    },
    {
        path: '/seller/logs',
        meta: {
            title: '操作日志',
            role: 'seller'
        },
        component: (resolve) => require(['./views/seller/logs.vue'], resolve)
    },
    /* ------------------------------ 个人资料（买家 / 卖家通用） ------------------------------ */
    {
        path: '/profile',
        meta: {
            title: '个人资料'
        },
        component: (resolve) => require(['./views/profile.vue'], resolve)
    },
    /* ------------------------------ 登录 ------------------------------ */
    {
        path: '/login/:loginStatus',
        meta: {
            title: '登录注册'
        },
        component: (resolve) => require(['./views/login.vue'], resolve)
    },
    {
        path: '*',
        redirect: () => homePath()
    }
];
export default routers;
