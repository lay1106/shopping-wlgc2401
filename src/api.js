// 统一请求封装：自动带上登录 token，并把结果整理成 { ok, status, data, code, message }
// 后端统一返回 { code, message, data, requestId }：code === 0 成功，非 0 与 HTTP 状态码一致
export function getToken(){
    return window.localStorage.getItem('token') || '';
}

function unwrapBody(body){
    if (body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'code')) {
        const data = (body.data && typeof body.data === 'object') ? body.data : {};
        // 兼容原有页面读取 result.data.message 的写法
        if (body.code !== 0 && data.message === undefined && body.message) {
            data.message = body.message;
        }
        return {
            code: Number(body.code) || 0,
            message: body.message || '',
            data: data,
            requestId: body.requestId || ''
        };
    }
    return null;
}

export function api(url, options){
    const opts = Object.assign({}, options || {});
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    const token = getToken();
    if (token) {
        headers['X-Token'] = token;
    }
    opts.headers = headers;
    return fetch(url, opts).then(res => res.text().then(text => {
        let body = null;
        try {
            body = text ? JSON.parse(text) : {};
        } catch (e) {
            body = null;
        }
        const wrapped = unwrapBody(body);
        if (wrapped) {
            return {
                ok: res.ok && wrapped.code === 0,
                status: res.status,
                code: wrapped.code,
                message: wrapped.message,
                requestId: wrapped.requestId,
                data: wrapped.data
            };
        }
        // 非统一结构（例如服务未启动 / 代理错误页）
        return {
            ok: res.ok,
            status: res.status,
            data: (body && typeof body === 'object') ? body : { message: text ? String(text).slice(0, 200) : '请求失败' }
        };
    }));
}

// 登录态失效（token 过期 / 被清掉）时统一跳回登录页
export function handleUnauthorized(result){
    if (result && result.status === 401) {
        window.localStorage.removeItem('loginStatus');
        window.localStorage.removeItem('username');
        window.localStorage.removeItem('role');
        window.localStorage.removeItem('shopName');
        window.localStorage.removeItem('token');
        window.location.href = '/login/login';
        return true;
    }
    return false;
}
