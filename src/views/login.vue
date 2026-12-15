<template>
    <div class="login-page">
        <div class="login-card">
            <!-- 品牌区 -->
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
                    <h1>{{ login ? '欢迎回来' : '创建账号' }}</h1>
                    <p class="brand-sub">{{ login ? '登录后继续你的购物之旅' : '只需一步，即可开始购物' }}</p>
                </div>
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
                           placeholder="请输入账号"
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
                <p class="tip tip-error" v-if="errorMsg">{{ errorMsg }}</p>
                <p class="tip tip-ok" v-if="successMsg">{{ successMsg }}</p>

                <button class="btn-primary" type="submit" :disabled="loading">
                    {{ loading ? '处理中…' : (login ? '登 录' : '注 册') }}
                </button>
            </form>

            <p class="footnote">账号数据保存在服务端数据库，换设备也能登录</p>
        </div>
    </div>
</template>

<script>
    import util from '../util';
    export default {
        name: "login",
        data(){
            return {
                login: false,
                register: true,
                username: '',
                password: '',
                confirmPassword: '',
                errorMsg: '',
                successMsg: '',
                loading: false
            }
        },
        methods: {
            // 注册逻辑（数据写入服务端 SQLite 数据库）
            goLogin(){
                this.errorMsg = '';
                this.successMsg = '';

                // 1. 校验账号和密码是否为空
                if(!util.trim(this.username) || !util.trim(this.password)){
                    this.errorMsg = '账号或密码不能为空';
                    return;
                }
                // 2. 校验两次密码是否一致
                if(this.password !== this.confirmPassword){
                    this.errorMsg = '两次输入的密码不一致';
                    this.password = '';
                    this.confirmPassword = '';
                    return;
                }

                // 3. 调用后端注册接口
                this.loading = true;
                fetch('/api/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: this.username.trim(),
                        password: this.password
                    })
                }).then(res => res.json().then(data => ({ ok: res.ok, data })))
                  .then(({ ok, data }) => {
                      this.loading = false;
                      if(!ok){
                          this.errorMsg = data.message || '注册失败';
                          return;
                      }
                      // 注册成功：切到登录页，账号保留方便直接登录
                      this.successMsg = '注册成功，请使用该账号登录';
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
                this.password = '';
                this.confirmPassword = '';
            },

            // 登录逻辑
            goHome(){
                this.errorMsg = '';
                this.successMsg = '';

                // 1. 校验账号和密码是否为空
                if(!util.trim(this.username) || !util.trim(this.password)){
                    this.errorMsg = '账号或密码不能为空';
                    return;
                }

                // 2. 调用后端登录接口校验
                this.loading = true;
                fetch('/api/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: this.username.trim(),
                        password: this.password
                    })
                }).then(res => res.json().then(data => ({ ok: res.ok, data })))
                  .then(({ ok, data }) => {
                      this.loading = false;
                      if(!ok){
                          this.errorMsg = data.message || '登录失败';
                          return;
                      }
                      // 3. 登录成功：只记录会话状态，账号数据留在数据库里
                      this.successMsg = '登录成功，正在进入…';
                      window.localStorage.setItem('loginStatus', 'login');
                      window.localStorage.setItem('username', data.username);
                      this.$store.commit('getUser', data.username);
                      setTimeout(() => {
                          window.location.href = '/list';
                      }, 500);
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
                // 退出登录：只清会话状态，不删账号（账号在数据库里）
                window.localStorage.removeItem('loginStatus');
                window.localStorage.removeItem('username');
                this.$store.commit('getLoginStatus', false);
                return;
            }
            // 已登录直接进首页
            if(this.$store.state.loginStatus){
                window.location.href = '/list';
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
    /* 切换标签 */
    .tabs{
        display: flex;
        margin: 24px 0 22px;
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
        line-height: 1.5;
        border-radius: 8px;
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
        margin-top: 18px;
        text-align: center;
        font-size: 12px;
        color: #a8b2bd;
    }
    @media (max-width: 480px){
        .login-card{
            padding: 26px 20px 20px;
            border-radius: 14px;
        }
    }
</style>
