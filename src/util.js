export default {
    //去除前后空格
    trim(str){
        return str.replace(/^\s*(.*?)\s*$/g, '$1');
    },
    //数组去重
    getFilterArray(array){
        const set = new Set(array);
        return [...set];
    },
    //把秒数格式化成易读的间隔文案（如 1200 -> "20 分钟"）
    refreshLabel(seconds){
        const s = Math.max(1, Math.round(Number(seconds) || 0));
        if(s >= 60 && s % 60 === 0) return (s / 60) + ' 分钟';
        if(s >= 60) return Math.floor(s / 60) + ' 分 ' + (s % 60) + ' 秒';
        return s + ' 秒';
    },
    //运费规则（与后端一致）：商品总额满 99 元包邮，否则运费 10 元
    shippingFee(goodsAmount){
        const amount = Number(goodsAmount) || 0;
        if(amount <= 0) return 0;
        return amount >= 99 ? 0 : 10;
    },
    //金额保留两位小数
    round2(n){
        return Math.round((Number(n) || 0) * 100) / 100;
    },
    //金额展示：整数不带小数位，其余保留两位
    money(n){
        const v = Math.round((Number(n) || 0) * 100) / 100;
        return Number.isInteger(v) ? String(v) : v.toFixed(2);
    }
}