<template>
    <div class="login-page">
        <!-- 第一步：选择身份（我是买家 / 我是商户） -->
        <div class="login-card entry-card" v-if="!role">
            <div class="brand">
                <div class="brand-logo">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none"
                         stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="9.5" cy="20" r="1.5"></circle>
                        <circle cx="18" cy="20" r="1.5"></circle>
                        <path d="M2.5 3.5h2.3l2.3 10.6h11l2.1-7.8H6.1"></path>
                    </svg>
                </div>
                <div class="brand-text">
                    <h1>欢迎来到购物商城</h1>
                    <p class="brand-sub">请选择你的身份进入</p>
                </div>
            </div>

            <p class="tip tip-ok" v-if="successMsg">{{ successMsg }}</p>

            <div class="entry-list">
                <div class="entry-item buyer" @click="chooseRole('buyer')">
                    <div class="entry-icon">
                        <svg viewBox="0 0 24 24" width="22" height="22" fill="none"
                             stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                            <circle cx="12" cy="8" r="3.6"></circle>
                            <path d="M4.5 20c.8-3.6 3.7-5.6 7.5-5.6s6.7 2 7.5 5.6"></path>
                        </svg>
                    </div>
                    <div class="entry-body">
                        <b>我是买家</b>
                        <span>浏览商品、加购下单、查看订单与评价</span>
                    </div>
                    <div class="entry-arrow">→</div>
                </div>
                <div class="entry-item seller" @click="chooseRole('seller')">
                    <div class="entry-icon">
                        <svg viewBox="0 0 24 24" width="22" height="22" fill="none"
                             stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M4 9.5 5.5 4h13L20 9.5"></path>
                            <path d="M4 9.5h16V20H4z"></path>
                            <path d="M9.5 20v-5.5h5V20"></path>
                        </svg>
                    </div>
                    <div class="entry-body">
                        <b>我是商户</b>
                        <span>上架商品、处理订单、管理店铺优惠券</span>
                    </div>
                    <div class="entry-arrow">→</div>
                </div>
            </div>

            <p class="footnote">买家与商户共用账号体系，注册时确定身份</p>
            <p class="footnote">账号数据保存在服务端数据库，换设备也能登录</p>
        </div>

        <!-- 第二步：对应身份的登录 / 注册表单 -->
        <div class="login-card" v-else>
            <!-- 品牌区 -->
            <div class="brand">
                <div class="brand-logo" :class="{ seller: role === 'seller' }">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none"
                         stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="9.5" cy="20" r="1.5"></circle>
                        <circle cx="18" cy="20" r="1.5"></circle>
                        <path d="M2.5 3.5h2.3l2.3 10.6h11l2.1-7.8H6.1"></path>
                    </svg>
                </div>
                <div class="brand-text">
                    <h1>{{ title }}</h1>
                    <p class="brand-sub">{{ subtitle }}</p>
                </div>
            </div>

            <!-- 当前身份 + 切换入口 -->
            <div class="role-bar">
                <span class="role-badge" :class="role">
                    {{ role === 'seller' ? '我是商户' : '我是买家' }}
                </span>
                <span class="role-switch" @click="backToEntry">切换身份</span>
            </div>

            <!-- 登录 / 注册切换 -->
            <div class="tabs">
                <div class="tab" :class="{ on: login }" @click="changeLogin(true, false)">登 录</div>
                <div class="tab" :class="{ on: register }" @click="changeLogin(false, true)">注 册</div>
            </div>

            <form class="form" @submit.prevent="login ? goHome() : goLogin()">
                <div class="field">
                    <label class="field-label">用户账号</label>
                    <input class="field-input"
                           type="text"
                           v-model="username"
                           :placeholder="role === 'seller' ? '请输入商户账号' : '请输入买家账号'"
                           autocomplete="username">
                </div>

                <div class="field">
                    <label class="field-label">用户密码</label>
                    <input class="field-input"
                           type="password"
                           v-model="password"
                           placeholder="请输入密码"
                           :autocomplete="login ? 'current-password' : 'new-password'">
                </div>

                <div class="field" v-if="register">
                    <label class="field-label">确认密码</label>
                    <input class="field-input"
                           type="password"
                           v-model="confirmPassword"
                           placeholder="请再次输入密码"
                           autocomplete="new-password">
                </div>

                <!-- 提示信息 -->
                <p class="tip tip-error" v-if="errorMsg">
                    {{ errorMsg }}
                    <span class="tip-link" v-if="correctRole" @click="switchToCorrectRole">
                        切换到「我是{{ correctRole === 'seller' ? '商户' : '买家' }}」登录
                    </span>
                </p>
                <p class="tip tip-ok" v-if="successMsg">{{ successMsg }}</p>

                <button class="btn-primary" type="submit" :disabled="loading">
                    {{ loading ? '处理中…' : (login ? '登 录' : '注 册') }}
                </button>
            </form>

            <template v-if="role === 'seller'">
                <p class="footnote">演示商户：seller（声动影音馆）/ seller2（极客外设馆）/ seller3（生活优选馆）</p>
                <p class="footnote">商户演示密码均为 seller123 · 也可注册新商户，从空白店铺开始添加商品</p>
            </template>
            <template v-else>
                <p class="footnote">还没有买家账号？点上方「注 册」几秒即可创建</p>
            </template>
        </div>
    </div>
</template>

<script>
    import util from '../util';
    import { api, getToken } from '../api';
    export default {
        name: "login",
        data(){
            return {
                // 当前选择的身份：'' 未选择（显示入口页）/ buyer 买家 / seller 商户
                role: '',
                login: true,
                register: false,
                username: '',
                password: '',
                confirmPassword: '',
                errorMsg: '',
                successMsg: '',
                // 账号身份与所选入口不符时，后端会返回正确身份，用于一键切换
                correctRole: '',
                loading: false
            }
        },
        computed: {
            title(){
                if(this.login){
                    return this.role === 'seller' ? '商户登录' : '买家登录';
                }
                return this.role === 'seller' ? '创建商户账号' : '创建买家账号';
            },
            subtitle(){
                if(this.role === 'seller'){
                    return this.login ? '登录后进入商户后台，管理商品与订单' : '注册后获得一个空白店铺，可自行上架商品';
                }
                return this.login ? '登录后继续你的购物之旅' : '注册买家账号，开始挑选商品';
            }
        },
        methods: {
            // 选择身份进入对应登录页
            chooseRole(role){
                this.role = role;
                this.errorMsg = '';
                this.successMsg = '';
                this.correctRole = '';
                this.password = '';
                this.confirmPassword = '';
                this.login = true;
                this.register = false;
            },
            // 返回身份选择页
            backToEntry(){
                this.role = '';
                this.errorMsg = '';
                this.successMsg = '';
                this.correctRole = '';
            },
            // 账号身份选错入口时，一键切到正确身份（保留已填账号）
            switchToCorrectRole(){
                if(!this.correctRole) return;
                const username = this.username;
                this.chooseRole(this.correctRole);
                this.username = username;
                this.login = true;
                this.register = false;
            },

            // 注册逻辑（数据写入服务端 SQLite 数据库）
            goLogin(){
                this.errorMsg = '';
                this.successMsg = '';

                // 1. 校验账号和密码是否为空
                if(!util.trim(this.username) || !util.trim(this.password)){
                    this.errorMsg = '账号或密码不能为空';
                    return;
                }
                if(util.trim(this.username).length < 2){
                    this.errorMsg = '账号至少 2 个字符';
                    return;
                }
                if(this.password.length < 6){
                    this.errorMsg = '密码至少 6 位';
                    return;
                }
                // 2. 校验两次密码是否一致
                if(this.password !== this.confirmPassword){
                    this.errorMsg = '两次输入的密码不一致';
                    this.password = '';
                    this.confirmPassword = '';
                    return;
                }

                // 3. 调用后端注册接口（身份取当前入口）
                this.loading = true;
                api('/api/register', {
                    method: 'POST',
                    body: JSON.stringify({
                        username: this.username.trim(),
                        password: this.password,
                        role: this.role
                    })
                }).then(result => {
                      this.loading = false;
                      if(!result.ok){
                          this.errorMsg = result.data.message || '注册失败';
                          return;
                      }
                      // 注册成功：切到登录页，账号保留方便直接登录
                      this.successMsg = result.data.message || '注册成功，请使用该账号登录';
                      this.login = true;
                      this.register = false;
                      this.password = '';
                      this.confirmPassword = '';
                  })
                  .catch(() => {
                      this.loading = false;
                      this.errorMsg = '网络异常，请确认后端服务已启动';
                  });
            },

            // 切换界面
            changeLogin(b1, b2){
                this.login = b1;
                this.register = b2;
                this.errorMsg = '';
                this.successMsg = '';
                this.correctRole = '';
                this.password = '';
                this.confirmPassword = '';
            },

            // 登录逻辑
            goHome(){
                this.errorMsg = '';
                this.successMsg = '';
                this.correctRole = '';

                // 1. 校验账号和密码是否为空
                if(!util.trim(this.username) || !util.trim(this.password)){
                    this.errorMsg = '账号或密码不能为空';
                    return;
                }

                // 2. 调用后端登录接口校验（带上所选身份，供后端核对）
                this.loading = true;
                api('/api/login', {
                    method: 'POST',
                    body: JSON.stringify({
                        username: this.username.trim(),
                        password: this.password,
                        role: this.role
                    })
                }).then(result => {
                      this.loading = false;
                      if(!result.ok){
                          this.errorMsg = result.data.message || '登录失败';
                          // 身份选错：记下正确身份，显示一键切换
                          if(result.data.correctRole){
                              this.correctRole = result.data.correctRole;
                          }
                          return;
                      }
                      const data = result.data;
                      // 3. 登录成功：记录会话状态、角色和 token（账号数据留在数据库里）
                      this.successMsg = '登录成功，正在进入…';
                      window.localStorage.setItem('loginStatus', 'login');
                      window.localStorage.setItem('username', data.username);
                      window.localStorage.setItem('role', data.role || 'buyer');
                      window.localStorage.setItem('shopName', data.shopName || '');
                      window.localStorage.setItem('token', data.token || '');
                      this.$store.commit('getUser', data.username);
                      this.$store.commit('getShopName', data.shopName || '');
                      // 4. 按角色进入不同页面：商户 -> 商户后台，买家 -> 商城首页
                      setTimeout(() => {
                          window.location.href = data.role === 'seller' ? '/seller' : '/home';
                      }, 400);
                  })
                  .catch(() => {
                      this.loading = false;
                      this.errorMsg = '网络异常，请确认后端服务已启动';
                  });
            }
        },
        created(){
            // 获取路由中的参数
            if(this.$route.params.loginStatus === 'logout'){
                // 通知服务端删除本次 token 会话
                fetch('/api/logout', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Token': getToken()
                    }
                }).catch(() => {});
                // 退出登录：只清会话状态，不删账号和购物车（购物车按账号存在本地）
                window.localStorage.removeItem('loginStatus');
                window.localStorage.removeItem('username');
                window.localStorage.removeItem('role');
                window.localStorage.removeItem('shopName');
                window.localStorage.removeItem('token');
                this.$store.commit('getLoginStatus', false);
                this.$store.commit('getShopName', '');
                this.errorMsg = '';
                this.correctRole = '';
                this.role = '';
                this.successMsg = '已退出登录，请重新选择身份';
                return;
            }
            // 已登录直接进各自首页
            if(this.$store.state.loginStatus){
                window.location.href = window.localStorage.getItem('role') === 'seller' ? '/seller' : '/home';
            }
        }
    }
</script>

<style scoped>
    .login-page{
        min-height: 100vh;
        box-sizing: border-box;
        padding: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        background:
            radial-gradient(circle at 12% 18%, rgba(45,140,240,.16), transparent 46%),
            radial-gradient(circle at 88% 82%, rgba(87,190,255,.16), transparent 46%),
            linear-gradient(160deg, #f4f8ff 0%, #f8f8f9 55%, #eef6ff 100%);
    }
    .login-card{
        width: 100%;
        max-width: 400px;
        box-sizing: border-box;
        padding: 34px 32px 26px;
        background: #fff;
        border: 1px solid #eef1f6;
        border-radius: 18px;
        box-shadow: 0 18px 44px rgba(30,74,140,.10), 0 2px 6px rgba(30,74,140,.04);
    }
    .login-card.entry-card{
        max-width: 440px;
    }
    /* 品牌区 */
    .brand{
        display: flex;
        align-items: center;
    }
    .brand-logo{
        flex: none;
        width: 46px;
        height: 46px;
        border-radius: 13px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(135deg, #4f9cf7 0%, #2d8cf0 55%, #1f74d8 100%);
        box-shadow: 0 8px 18px rgba(45,140,240,.32);
    }
    .brand-logo.seller{
        background: linear-gradient(135deg, #31b98a 0%, #14a074 55%, #0d855f 100%);
        box-shadow: 0 8px 18px rgba(20,160,116,.28);
    }
    .brand-text{
        margin-left: 14px;
    }
    .brand-text h1{
        font-size: 20px;
        font-weight: 600;
        color: #1f2a37;
        letter-spacing: .5px;
    }
    .brand-sub{
        margin-top: 4px;
        font-size: 13px;
        color: #8b96a3;
    }
    /* 身份选择入口 */
    .entry-list{
        margin: 26px 0 8px;
        display: flex;
        flex-direction: column;
        gap: 14px;
    }
    .entry-item{
        display: flex;
        align-items: center;
        padding: 18px 16px;
        border: 1px solid #e2e7ee;
        border-radius: 14px;
        background: #fbfcfe;
        cursor: pointer;
        transition: all .18s;
        user-select: none;
    }
    .entry-item:hover{
        transform: translateY(-1px);
        box-shadow: 0 10px 24px rgba(30,74,140,.10);
    }
    .entry-item.buyer:hover{
        border-color: #2d8cf0;
        background: #f4f9ff;
    }
    .entry-item.seller:hover{
        border-color: #14a074;
        background: #f2fbf7;
    }
    .entry-icon{
        flex: none;
        width: 44px;
        height: 44px;
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .entry-item.buyer .entry-icon{
        color: #2d8cf0;
        background: #e8f3ff;
    }
    .entry-item.seller .entry-icon{
        color: #14a074;
        background: #e3f7ef;
    }
    .entry-body{
        flex: 1;
        margin-left: 14px;
        min-width: 0;
    }
    .entry-body b{
        display: block;
        font-size: 16px;
        font-weight: 600;
        color: #1f2a37;
    }
    .entry-body span{
        display: block;
        margin-top: 4px;
        font-size: 12px;
        line-height: 1.5;
        color: #8b96a3;
    }
    .entry-arrow{
        flex: none;
        margin-left: 10px;
        font-size: 18px;
        color: #b4bdc7;
        transition: transform .18s, color .18s;
    }
    .entry-item.buyer:hover .entry-arrow{
        color: #2d8cf0;
        transform: translateX(3px);
    }
    .entry-item.seller:hover .entry-arrow{
        color: #14a074;
        transform: translateX(3px);
    }
    /* 当前身份条 */
    .role-bar{
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-top: 18px;
    }
    .role-badge{
        display: inline-flex;
        align-items: center;
        padding: 4px 12px;
        font-size: 12px;
        font-weight: 600;
        border-radius: 999px;
    }
    .role-badge.buyer{
        color: #1f74d8;
        background: #e8f3ff;
    }
    .role-badge.seller{
        color: #0d855f;
        background: #e3f7ef;
    }
    .role-switch{
        font-size: 12px;
        color: #7a8794;
        cursor: pointer;
    }
    .role-switch:hover{
        color: #2d8cf0;
        text-decoration: underline;
    }
    /* 切换标签 */
    .tabs{
        display: flex;
        margin: 16px 0 22px;
        padding: 4px;
        background: #f2f5f9;
        border-radius: 11px;
    }
    .tab{
        flex: 1;
        padding: 9px 0;
        text-align: center;
        font-size: 14px;
        color: #7a8794;
        border-radius: 8px;
        cursor: pointer;
        transition: all .18s;
        user-select: none;
    }
    .tab:hover{
        color: #2d8cf0;
    }
    .tab.on{
        background: #fff;
        color: #2d8cf0;
        font-weight: 600;
        box-shadow: 0 1px 4px rgba(31,42,55,.10);
    }
    /* 表单 */
    .field{
        margin-bottom: 16px;
    }
    .field-label{
        display: block;
        margin-bottom: 7px;
        font-size: 13px;
        color: #5c6b77;
    }
    .field-input{
        width: 100%;
        height: 44px;
        box-sizing: border-box;
        padding: 0 14px;
        font-size: 14px;
        font-family: inherit;
        color: #1f2a37;
        background: #fbfcfe;
        border: 1px solid #e2e7ee;
        border-radius: 10px;
        outline: none;
        transition: border-color .2s, box-shadow .2s, background .2s;
    }
    .field-input::placeholder{
        color: #b4bdc7;
    }
    .field-input:focus{
        background: #fff;
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.13);
    }
    /* 提示 */
    .tip{
        margin: -4px 0 14px;
        padding: 9px 12px;
        font-size: 13px;
        line-height: 1.6;
        border-radius: 8px;
    }
    .tip-ok{
        margin: 16px 0 0;
    }
    .tip-error{
        color: #d92d20;
        background: #fef3f2;
        border: 1px solid #fde2df;
    }
    .tip-ok{
        color: #0f8a4d;
        background: #eefaf2;
        border: 1px solid #d5f2e2;
    }
    .tip-link{
        display: inline-block;
        margin-left: 4px;
        color: #2d8cf0;
        font-weight: 600;
        cursor: pointer;
        text-decoration: underline;
    }
    /* 主按钮 */
    .btn-primary{
        width: 100%;
        height: 46px;
        margin-top: 4px;
        font-size: 15px;
        font-family: inherit;
        font-weight: 500;
        letter-spacing: 2px;
        color: #fff;
        border: none;
        border-radius: 10px;
        cursor: pointer;
        background: linear-gradient(135deg, #4f9cf7 0%, #2d8cf0 60%, #1f74d8 100%);
        box-shadow: 0 8px 18px rgba(45,140,240,.28);
        transition: transform .12s, box-shadow .2s, filter .2s;
    }
    .btn-primary:hover{
        filter: brightness(1.04);
        box-shadow: 0 10px 22px rgba(45,140,240,.34);
    }
    .btn-primary:active{
        transform: translateY(1px);
    }
    .btn-primary:disabled{
        cursor: default;
        filter: grayscale(.15);
        opacity: .65;
        box-shadow: none;
    }
    .footnote{
        margin-top: 14px;
        text-align: center;
        font-size: 12px;
        color: #a8b2bd;
    }
    .footnote + .footnote{
        margin-top: 6px;
    }
    @media (max-width: 480px){
        .login-card{
            padding: 26px 20px 20px;
            border-radius: 14px;
        }
    }
</style>
