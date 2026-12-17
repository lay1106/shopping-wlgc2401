<template>
    <div class="profile-page">
        <div class="profile-head">
            <div>
                <router-link :to="isSeller ? '/seller' : '/mine'" class="profile-back">
                    ← 返回{{ isSeller ? '卖家工作台' : '个人中心' }}
                </router-link>
                <h1>个人资料</h1>
                <p>管理头像、联系邮箱与手机号，并可以在这里修改登录密码（登录状态有效期 24 小时）</p>
            </div>
            <router-link v-if="isSeller" to="/seller/shop" class="profile-link-btn">🏬 编辑店铺资料 →</router-link>
        </div>

        <div class="profile-card">
            <h2>基本资料</h2>
            <div class="profile-avatar-row">
                <div class="profile-avatar">
                    <img v-if="form.avatar" :src="form.avatar" alt="头像">
                    <span v-else>{{ avatarText }}</span>
                </div>
                <div class="profile-avatar-actions">
                    <input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" class="profile-file" @change="onAvatarFile">
                    <span class="btn primary" :class="{ disabled: uploading }" @click="pickFile">
                        {{ uploading ? '上传中…' : '上传新头像' }}
                    </span>
                    <span class="btn ghost" v-if="form.avatar" @click="clearAvatar">移除头像</span>
                    <p class="profile-hint">支持 JPG / PNG / WebP，单张不超过 2MB；不上传则显示用户名首字母。</p>
                </div>
            </div>
            <div class="profile-grid">
                <div class="profile-field">
                    <label>登录账号</label>
                    <input class="input" :value="username" disabled>
                </div>
                <div class="profile-field">
                    <label>账号身份</label>
                    <input class="input" :value="isSeller ? '卖家 / 商户' : '买家'" disabled>
                </div>
                <div class="profile-field">
                    <label>邮箱</label>
                    <input class="input" type="email" maxlength="80" v-model.trim="form.email" placeholder="如 name@example.com">
                </div>
                <div class="profile-field">
                    <label>手机号</label>
                    <input class="input" maxlength="11" v-model.trim="form.phone" placeholder="11 位手机号，用于接收订单通知">
                </div>
            </div>
            <div class="profile-msg" :class="{ error: !!profileError }" v-if="profileError || profileTip">
                {{ profileError || profileTip }}
            </div>
            <div class="profile-actions">
                <span class="btn primary" :class="{ disabled: savingProfile }" @click="saveProfile">
                    {{ savingProfile ? '保存中…' : '保存资料' }}
                </span>
            </div>
        </div>

        <div class="profile-card">
            <h2>修改密码</h2>
            <p class="profile-card-sub">修改成功后，其他设备上的登录会自动失效，当前浏览器保持登录。</p>
            <div class="profile-grid">
                <div class="profile-field">
                    <label>原密码 <span class="req">必填</span></label>
                    <input class="input" type="password" maxlength="64" v-model="pwd.oldPassword" placeholder="请输入当前密码">
                </div>
                <div class="profile-field"></div>
                <div class="profile-field">
                    <label>新密码 <span class="req">必填</span></label>
                    <input class="input" type="password" maxlength="64" v-model="pwd.newPassword" placeholder="6~64 位新密码">
                </div>
                <div class="profile-field">
                    <label>确认新密码 <span class="req">必填</span></label>
                    <input class="input" type="password" maxlength="64" v-model="pwd.confirm" placeholder="再次输入新密码" @keyup.enter="changePassword">
                </div>
            </div>
            <div class="profile-msg" :class="{ error: !!pwdError }" v-if="pwdError || pwdTip">
                {{ pwdError || pwdTip }}
            </div>
            <div class="profile-actions">
                <span class="btn primary" :class="{ disabled: savingPwd }" @click="changePassword">
                    {{ savingPwd ? '提交中…' : '修改密码' }}
                </span>
            </div>
        </div>

        <div class="profile-card">
            <div class="profile-card-head">
                <h2>最近操作日志</h2>
                <span class="profile-card-more" v-if="logs.length">最近 {{ logs.length }} 条</span>
            </div>
            <div class="profile-log-empty" v-if="!logs.length">暂无操作记录</div>
            <ul class="profile-logs" v-else>
                <li v-for="log in logs" :key="log.id">
                    <span class="log-action">{{ log.actionText }}</span>
                    <span class="log-detail">{{ log.detail }}</span>
                    <time class="log-time">{{ log.createdAt }}</time>
                </li>
            </ul>
        </div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../api';

    export default {
        name: 'profile',
        data(){
            return {
                form: { avatar: '', email: '', phone: '' },
                savingProfile: false,
                uploading: false,
                profileTip: '',
                profileError: '',
                pwd: { oldPassword: '', newPassword: '', confirm: '' },
                savingPwd: false,
                pwdTip: '',
                pwdError: '',
                logs: []
            };
        },
        computed: {
            username(){
                return this.$store.state.username || '';
            },
            isSeller(){
                return this.$store.state.role === 'seller';
            },
            avatarText(){
                return (this.username || '好').slice(0, 1).toUpperCase();
            }
        },
        created(){
            this.loadProfile();
            this.loadLogs();
        },
        methods: {
            loadProfile(){
                api('/api/me').then(result => {
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.profileError = result.data.message || '资料加载失败';
                        return;
                    }
                    const user = result.data.user || {};
                    this.form.avatar = user.avatar || '';
                    this.form.email = user.email || '';
                    this.form.phone = user.phone || '';
                    this.$store.commit('setAvatar', this.form.avatar);
                }).catch(() => {
                    this.profileError = '网络异常，请稍后重试';
                });
            },
            loadLogs(){
                api('/api/logs?limit=8').then(result => {
                    if(result.ok) this.logs = result.data.logs || [];
                }).catch(() => {});
            },
            pickFile(){
                if(this.uploading) return;
                if(this.$refs.fileInput) this.$refs.fileInput.click();
            },
            onAvatarFile(e){
                const file = e.target.files && e.target.files[0];
                if(!file) return;
                if(!/^image\/(jpeg|png|webp)$/i.test(file.type)){
                    this.profileError = '仅支持 JPG / PNG / WebP 图片';
                    this.profileTip = '';
                    e.target.value = '';
                    return;
                }
                if(file.size > 2 * 1024 * 1024){
                    this.profileError = '图片过大，请压缩后再上传（单张最大 2MB）';
                    this.profileTip = '';
                    e.target.value = '';
                    return;
                }
                this.uploading = true;
                this.profileError = '';
                this.profileTip = '';
                const reader = new FileReader();
                reader.onload = () => {
                    api('/api/uploads', {
                        method: 'POST',
                        body: JSON.stringify({ dataUrl: reader.result })
                    }).then(result => {
                        this.uploading = false;
                        if(handleUnauthorized(result)) return;
                        if(!result.ok){
                            this.profileError = result.data.message || '头像上传失败';
                            return;
                        }
                        this.form.avatar = result.data.url || '';
                        this.$store.commit('setAvatar', this.form.avatar);
                        this.profileTip = '头像已上传，记得点击「保存资料」生效';
                    }).catch(() => {
                        this.uploading = false;
                        this.profileError = '网络异常，头像上传失败';
                    });
                };
                reader.onerror = () => {
                    this.uploading = false;
                    this.profileError = '读取图片失败，请重新选择';
                };
                reader.readAsDataURL(file);
                e.target.value = '';
            },
            clearAvatar(){
                this.form.avatar = '';
                this.profileTip = '已移除头像，点击「保存资料」生效';
                this.profileError = '';
            },
            saveProfile(){
                if(this.savingProfile) return;
                this.profileError = '';
                this.profileTip = '';
                if(this.form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(this.form.email)){
                    this.profileError = '请填写正确的邮箱地址';
                    return;
                }
                if(this.form.phone && !/^1[3-9]\d{9}$/.test(this.form.phone)){
                    this.profileError = '请填写正确的 11 位手机号';
                    return;
                }
                this.savingProfile = true;
                api('/api/me', {
                    method: 'PUT',
                    body: JSON.stringify({
                        avatar: this.form.avatar,
                        email: this.form.email,
                        phone: this.form.phone
                    })
                }).then(result => {
                    this.savingProfile = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.profileError = result.data.message || '保存失败';
                        return;
                    }
                    const user = result.data.user || {};
                    this.form.avatar = user.avatar || '';
                    this.form.email = user.email || '';
                    this.form.phone = user.phone || '';
                    this.$store.commit('setAvatar', this.form.avatar);
                    this.profileTip = result.data.message || '个人资料已保存';
                    this.loadLogs();
                }).catch(() => {
                    this.savingProfile = false;
                    this.profileError = '网络异常，请稍后重试';
                });
            },
            changePassword(){
                if(this.savingPwd) return;
                this.pwdError = '';
                this.pwdTip = '';
                if(!this.pwd.oldPassword || !this.pwd.newPassword){
                    this.pwdError = '请填写原密码和新密码';
                    return;
                }
                if(this.pwd.newPassword.length < 6){
                    this.pwdError = '新密码至少 6 位';
                    return;
                }
                if(this.pwd.newPassword !== this.pwd.confirm){
                    this.pwdError = '两次输入的新密码不一致';
                    return;
                }
                if(this.pwd.newPassword === this.pwd.oldPassword){
                    this.pwdError = '新密码不能与原密码相同';
                    return;
                }
                this.savingPwd = true;
                api('/api/me/password', {
                    method: 'POST',
                    body: JSON.stringify({
                        oldPassword: this.pwd.oldPassword,
                        newPassword: this.pwd.newPassword
                    })
                }).then(result => {
                    this.savingPwd = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.pwdError = result.data.message || '修改失败';
                        return;
                    }
                    this.pwd = { oldPassword: '', newPassword: '', confirm: '' };
                    this.pwdTip = result.data.message || '密码修改成功，其他设备上的登录已失效';
                    this.loadLogs();
                }).catch(() => {
                    this.savingPwd = false;
                    this.pwdError = '网络异常，请稍后重试';
                });
            }
        }
    };
</script>

<style scoped>
    .profile-page{
        max-width: 780px;
        margin: 0 auto;
        padding: 24px 16px 56px;
    }
    .profile-head{
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 16px;
    }
    .profile-back{
        display: inline-block;
        margin-bottom: 8px;
        font-size: 13px;
        color: #8b96a3;
    }
    .profile-back:hover{ color: #2d8cf0; }
    .profile-head h1{
        font-size: 24px;
        font-weight: 700;
        color: #1f2a37;
    }
    .profile-head p{
        margin-top: 6px;
        font-size: 13px;
        color: #8b96a3;
    }
    .profile-link-btn{
        padding: 9px 16px;
        font-size: 13px;
        color: #2d8cf0;
        background: #eef6ff;
        border: 1px solid #d3e6ff;
        border-radius: 10px;
        white-space: nowrap;
    }
    .profile-link-btn:hover{ background: #e2f0ff; }
    .profile-card{
        margin-top: 14px;
        padding: 22px 24px;
        background: #fff;
        border: 1px solid #edf0f5;
        border-radius: 16px;
        box-shadow: 0 2px 10px rgba(31,42,55,.03);
    }
    .profile-card h2{
        font-size: 16px;
        font-weight: 600;
        color: #1f2a37;
    }
    .profile-card-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
    }
    .profile-card-sub{
        margin-top: 6px;
        font-size: 12.5px;
        color: #9aa5b1;
    }
    .profile-card-more{
        font-size: 12px;
        color: #9aa5b1;
    }
    .profile-avatar-row{
        display: flex;
        align-items: center;
        gap: 18px;
        margin: 18px 0 20px;
    }
    .profile-avatar{
        flex: none;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 74px;
        height: 74px;
        font-size: 30px;
        font-weight: 800;
        color: #fff;
        background: linear-gradient(135deg, #2d8cf0, #63b3ff);
        border-radius: 50%;
        overflow: hidden;
        box-shadow: 0 8px 18px rgba(45,140,240,.24);
    }
    .profile-avatar img{
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
    }
    .profile-avatar-actions{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
    }
    .profile-file{ display: none; }
    .profile-hint{
        width: 100%;
        font-size: 12px;
        color: #9aa5b1;
    }
    .profile-grid{
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px 18px;
    }
    .profile-field{
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .profile-field label{
        font-size: 12.5px;
        color: #5c6b77;
    }
    .profile-field .req{
        color: #e5484d;
    }
    .profile-field .input,
    .profile-card .input{
        width: 100%;
        height: 38px;
        padding: 0 12px;
        font-size: 13.5px;
        font-family: inherit;
        color: #1f2a37;
        background: #fff;
        border: 1px solid #e3e8ef;
        border-radius: 9px;
        outline: none;
        box-sizing: border-box;
        transition: border-color .16s, box-shadow .16s;
    }
    .profile-card .input:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.1);
    }
    .profile-card .input:disabled{
        color: #8b96a3;
        background: #f7f9fc;
    }
    .profile-msg{
        margin-top: 14px;
        padding: 8px 12px;
        font-size: 12.5px;
        color: #0f8a4d;
        background: #eefaf2;
        border: 1px solid #d5f2e2;
        border-radius: 8px;
    }
    .profile-msg.error{
        color: #d92d20;
        background: #fef3f2;
        border-color: #fde2df;
    }
    .profile-actions{
        display: flex;
        justify-content: flex-end;
        margin-top: 16px;
    }
    .btn{
        display: inline-block;
        height: 36px;
        line-height: 34px;
        padding: 0 18px;
        font-size: 13px;
        border-radius: 9px;
        cursor: pointer;
        user-select: none;
        box-sizing: border-box;
        transition: all .16s;
    }
    .btn.primary{
        color: #fff;
        background: #2d8cf0;
        border: 1px solid #2d8cf0;
    }
    .btn.primary:hover{ background: #1f7ae0; }
    .btn.ghost{
        color: #5c6b77;
        background: #fff;
        border: 1px solid #e3e8ef;
    }
    .btn.ghost:hover{ color: #2d8cf0; border-color: #9ccfff; }
    .btn.disabled{
        opacity: .55;
        cursor: not-allowed;
    }
    .profile-log-empty{
        margin-top: 14px;
        font-size: 13px;
        color: #9aa5b1;
    }
    .profile-logs{
        margin: 12px 0 0;
        padding: 0;
        list-style: none;
    }
    .profile-logs li{
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 10px 0;
        border-bottom: 1px dashed #eef1f5;
        font-size: 12.5px;
    }
    .profile-logs li:last-child{ border-bottom: none; }
    .log-action{
        flex: none;
        padding: 1px 8px;
        font-size: 11.5px;
        color: #2d8cf0;
        background: #eef6ff;
        border-radius: 999px;
        white-space: nowrap;
    }
    .log-detail{
        flex: 1;
        min-width: 0;
        line-height: 1.6;
        color: #4a5a6a;
        word-break: break-word;
    }
    .log-time{
        flex: none;
        color: #9aa5b1;
        font-size: 12px;
        white-space: nowrap;
    }
    @media (max-width: 640px){
        .profile-page{ padding: 14px 12px 40px; }
        .profile-card{ padding: 18px 16px; }
        .profile-grid{ grid-template-columns: 1fr; }
        .profile-avatar-row{ gap: 14px; }
        .profile-avatar{ width: 62px; height: 62px; font-size: 24px; }
        .profile-logs li{ flex-wrap: wrap; }
        .log-time{ width: 100%; }
    }
</style>
