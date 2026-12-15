<template>
    <div class="cart">
        <div class="cart-header">
            <div class="cart-header-title">购物清单</div>
            <div class="cart-header-main">
                <div class="cart-info">商品信息</div>
                <div class="cart-price">单价</div>
                <div class="cart-count">数量</div>
                <div class="cart-cost">小计</div>
                <div class="cart-delete">删除</div>
            </div>
        </div>
        <div class="cart-content">
            <!-- 列表显示购物清单 -->
            <div class="cart-content-main" v-for="(item, index) in cartList">
                <div class="cart-info">
                    <img :src="productDictList[item.id].image">
                    <span>{{productDictList[item.id].name}}</span>
                </div>
                <div class="cart-price">
                    ￥ {{productDictList[item.id].cost}}
                </div>
                <div class="cart-count">
                    <span class="cart-control-minus"
                          @click="handleCount(index, -1)">-</span>
                    {{item.count}}
                    <span class="cart-control-add"
                          @click="handleCount(index, 1)">+</span>
                </div>
                <div class="cart-cost">
                    ￥ {{productDictList[item.id].cost * item.count}}
                </div>
                <div class="cart-delete">
                    <span class="cart-control-delete"
                          @click="handleDelete(index)">删除</span>
                </div>
            </div>
            <div class="cart-empty" v-if="!cartList.length">购物车为空</div>
        </div>
        <div class="cart-address" v-show="cartList.length">
            <div class="cart-address-head">
                <span class="cart-address-label">收货信息</span>
                <span class="cart-address-required">必填</span>
            </div>
            <div class="cart-address-row">
                <div class="cart-address-field">
                    <input type="text"
                           class="cart-address-input"
                           :class="{ invalid: recipientError }"
                           v-model="recipient"
                           maxlength="20"
                           placeholder="收货人姓名"
                           @input="recipientError = ''">
                    <div class="cart-address-error" v-if="recipientError">{{ recipientError }}</div>
                </div>
                <div class="cart-address-field">
                    <input type="tel"
                           class="cart-address-input"
                           :class="{ invalid: phoneError }"
                           v-model="phone"
                           maxlength="11"
                           placeholder="手机号（11 位）"
                           @input="phoneError = ''">
                    <div class="cart-address-error" v-if="phoneError">{{ phoneError }}</div>
                </div>
            </div>
            <textarea class="cart-address-input"
                      :class="{ invalid: addressError }"
                      v-model="address"
                      rows="2"
                      placeholder="请填写详细收货地址，例如：北京市海淀区中关村大街 1 号 3 栋 502"
                      @input="addressError = ''"></textarea>
            <div class="cart-address-error" v-if="addressError">{{ addressError }}</div>
        </div>
        <div class="cart-promotion" v-show="cartList.length">
            <span>使用优惠券</span>
            <input type="text"
                   v-model="promotionCode"
                   :disabled="!!appliedCode"
                   placeholder="输入优惠码，如 wlgc2401">
            <span class="cart-control-promotion"
                  v-if="!appliedCode"
                  @click="handleCheckCode">验证</span>
            <span class="cart-control-cancel"
                  v-else
                  @click="handleCancelCoupon">取消使用</span>
            <span class="cart-promotion-tip"
                  :class="{ ok: !!appliedCode }"
                  v-if="promotionTip">{{ promotionTip }}</span>
        </div>
        <div class="cart-footer" v-show="cartList.length">
            <div class="cart-footer-desc">
                共计 <span>{{countAll}}</span>
            </div>
            <div class="cart-footer-desc">
                应付总额 <span>{{ Math.max(0, costAll - promotion) }}</span>
                <br>
                <template v-if="promotion">
                    (优惠<span>￥ {{promotion}} </span>)
                </template>
            </div>
            <div class="cart-footer-desc">
                <div class="cart-control-order"
                     :class="{ 'cart-control-order-disabled': !addressReady || submitting }"
                     @click="handleOrder">{{ submitting ? '提交中…' : '现在结算' }}</div>
            </div>
        </div>
        <div class="cart-order-tip" v-if="orderTip">{{ orderTip }}</div>
    </div>
</template>

<script>
    import product_data from '../product';
    export default {
        name: "cart",
        data(){
            return {
                promotion: 0,
                promotionCode: '',
                productList: product_data,
                // 收货信息（下单必填）
                recipient: '',
                phone: '',
                address: '',
                recipientError: '',
                phoneError: '',
                addressError: '',
                // 已生效的优惠券码（为空表示未使用优惠）
                appliedCode: '',
                promotionTip: '',
                // 下单请求进行中 / 下单失败提示
                submitting: false,
                orderTip: ''
            }
        },
        created(){
            // 记住上次填过的收货信息，下次进来自动带出（按账号区分）
            const key = 'address:' + (this.$store.state.username || '');
            this.recipient = window.localStorage.getItem('recipient:' + (this.$store.state.username || '')) || '';
            this.phone = window.localStorage.getItem('phone:' + (this.$store.state.username || '')) || '';
            this.address = window.localStorage.getItem(key) || '';
        },
        computed: {
            //购物车数据
            cartList(){
                return this.$store.state.cartList;
            },
            //设置字典对象，方便查询
            productDictList(){
                const dict = {};
                this.productList.forEach(item => {
                    dict[item.id] = item;
                });
                return dict;
            },
            //购物车商品总数
            countAll(){
                let count = 0;
                this.cartList.forEach(item => {
                    count += item.count;
                });
                return count;
            },
            //购物车商品总价
            costAll(){
                let cost = 0;
                this.cartList.forEach(item => {
                    cost += this.productDictList[item.id].cost * item.count;
                });
                return cost;
            },
            // 收货信息是否填完整（用于结算按钮置灰）
            addressReady(){
                return !!this.recipient.trim()
                    && /^1[3-9]\d{9}$/.test(this.phone.trim())
                    && !!this.address.trim();
            }
        },
        methods: {
            //通知Vuex,完成下单
            handleOrder(){
                if(this.submitting) return;

                // 收货人 / 手机号 / 地址 三项都要校验
                this.recipientError = '';
                this.phoneError = '';
                this.addressError = '';
                this.orderTip = '';

                const recipient = this.recipient.trim();
                const phone = this.phone.trim();
                const address = this.address.trim();
                let invalid = false;

                if(!recipient){
                    this.recipientError = '请填写收货人姓名';
                    invalid = true;
                }
                if(!/^1[3-9]\d{9}$/.test(phone)){
                    this.phoneError = '请填写正确的 11 位手机号';
                    invalid = true;
                }
                if(!address){
                    this.addressError = '请先填写收货地址，否则无法结算';
                    invalid = true;
                }
                if(invalid) return;

                // 记住收货信息，下次自动带出
                const user = this.$store.state.username || '';
                window.localStorage.setItem('recipient:' + user, recipient);
                window.localStorage.setItem('phone:' + user, phone);
                window.localStorage.setItem('address:' + user, address);

                // 商品明细（图、名、单价一起提交，订单页要展示）
                const items = this.cartList.map(item => {
                    const p = this.productDictList[item.id];
                    return {
                        id: item.id,
                        name: p.name,
                        image: p.image,
                        cost: p.cost,
                        count: item.count
                    };
                });

                this.submitting = true;

                // 下单 + 核销优惠券由服务端在同一个事务里完成
                fetch('/api/orders', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: this.$store.state.username || '',
                        recipient: recipient,
                        phone: phone,
                        address: address,
                        items: items,
                        couponCode: this.appliedCode
                    })
                }).then(res => res.json().then(data => ({ ok: res.ok, data })))
                  .then(({ ok, data }) => {
                      this.submitting = false;
                      if(!ok){
                          this.orderTip = data.message || '下单失败，请稍后重试';
                          return;
                      }
                      // 下单成功：清空购物车、撤掉优惠，跳到订单页看运输状态
                      this.$store.commit('emptyCart');
                      this.handleCancelCoupon();
                      this.$router.push('/orders');
                  })
                  .catch(() => {
                      this.submitting = false;
                      this.orderTip = '网络异常，请确认后端服务已启动';
                  });
            },
            // 验证优惠码：由服务端判断是否存在、是否满门槛、该账号是否已用过
            handleCheckCode(){
                const code = this.promotionCode.trim();
                if(!code){
                    // 清空输入框再点验证：不能残留上一次的优惠
                    this.promotion = 0;
                    this.appliedCode = '';
                    this.promotionTip = '请输入优惠码';
                    return;
                }

                fetch('/api/coupon/check', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: this.$store.state.username || '',
                        code: code,
                        total: this.costAll
                    })
                }).then(res => res.json().then(data => ({ ok: res.ok, data })))
                  .then(({ ok, data }) => {
                      if(!ok){
                          // 校验失败：清掉之前可能已生效的优惠，避免残留
                          this.promotion = 0;
                          this.appliedCode = '';
                          this.promotionTip = data.message || '优惠码无效';
                          return;
                      }
                      this.promotion = data.amount;
                      this.appliedCode = data.code;
                      this.promotionCode = data.code;
                      this.promotionTip = '已抵扣 ¥' + data.amount;
                  })
                  .catch(() => {
                      this.promotion = 0;
                      this.appliedCode = '';
                      this.promotionTip = '网络异常，请确认后端服务已启动';
                  });
            },
            // 取消使用优惠券
            handleCancelCoupon(){
                this.promotion = 0;
                this.appliedCode = '';
                this.promotionCode = '';
                this.promotionTip = '';
            },
            //修改购物车数量
            handleCount(index, count){
                //最小值设置1
                if(count < 0 && this.cartList[index].count === 1) return;
                this.$store.commit('editCartCount', {
                    id: this.cartList[index].id,
                    count: count
                });
            },
            //根据index查找商品id进行删除
            handleDelete(index){
                this.$store.commit('deleteCart', this.cartList[index].id);
            }
        }
    }
</script>

<style scoped>
    .cart{
        margin: 32px;
        background: #fff;
        border: 1px solid #dddee1;
        border-radius: 10px;
    }
    .cart-header-title{
        padding: 16px 32px;
        border-bottom: 1px solid #dddee1;
        border-radius: 10px 10px 0 0;
        background: #f8f8f9;
    }
    .cart-header-main{
        padding: 8px 32px;
        overflow: hidden;
        border-bottom: 1px solid #dddee1;
        background: #eee;
        overflow: hidden;
    }
    .cart-empty{
        text-align: center;
        padding: 32px;
    }
    .cart-header-main div{
        text-align: center;
        float: left;
        font-size: 14px;
    }
    div.cart-info{
        width: 60%;
        text-align: left;
    }
    .cart-price{
        width: 10%;
    }
    .cart-count{
        width: 10%;
    }
    .cart-cost{
        width: 10%;
    }
    .cart-delete {
        width: 10%;
    }
    .cart-content-main{
        padding: 0 32px;
        height: 60px;
        line-height: 60px;
        text-align: center;
        border-bottom: 1px dashed #e9eaec;
        overflow: hidden;
    }
    .cart-content-main div{
        float: left;
    }
    .cart-content-main img{
        width: 40px;
        height: 40px;
        position: relative;
        top: 10px;
    }
    .cart-control-minus,
    .cart-control-add{
        display: inline-block;
        margin: 0 4px;
        width: 24px;
        height: 24px;
        line-height: 22px;
        text-align: center;
        background: #f8f8f9;
        border-radius: 50%;
        box-shadow: 0 1px 1px rgba(0,0,0,.2);
        cursor: pointer;
    }
    .cart-control-delete{
        cursor: pointer;
        color: #2d8cf0;
    }
    .cart-promotion{
        padding: 16px 32px;
    }
    .cart-control-promotion,
    .cart-control-order{
        display: inline-block;
        padding: 8px 32px;
        border-radius: 6px;
        background: #2d8cf0;
        color: #fff;
        cursor: pointer;
    }
    .cart-control-promotion{
        padding: 2px 6px;
        font-size: 12px;
        border-radius: 3px;
    }
    .cart-promotion input{
        width: 200px;
        margin: 0 10px;
        padding: 6px 10px;
        font-size: 13px;
        font-family: inherit;
        color: #222;
        background: #fff;
        border: 1px solid #dddee1;
        border-radius: 4px;
        outline: none;
        transition: border-color .2s, box-shadow .2s;
    }
    .cart-promotion input:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.12);
    }
    .cart-promotion input:disabled{
        color: #8b96a3;
        background: #f5f7fa;
        cursor: not-allowed;
    }
    .cart-control-cancel{
        font-size: 12px;
        color: #8b96a3;
        cursor: pointer;
        text-decoration: underline;
    }
    .cart-control-cancel:hover{
        color: #f2352e;
    }
    .cart-promotion-tip{
        margin-left: 12px;
        font-size: 13px;
        color: #f2352e;
    }
    .cart-promotion-tip.ok{
        color: #0f8a4d;
    }
    .cart-footer{
        padding: 32px;
        text-align: right;
    }
    .cart-footer-desc{
        display: inline-block;
        padding: 0 16px;
    }
    .cart-footer-desc span{
        color: #f2352e;
        font-size: 20px;
    }
    /* 收货地址 */
    .cart-address{
        padding: 20px 32px 0;
    }
    .cart-address-head{
        display: flex;
        align-items: center;
        margin-bottom: 8px;
    }
    .cart-address-label{
        font-size: 14px;
        color: #5c6b77;
    }
    .cart-address-required{
        margin-left: 8px;
        padding: 0 6px;
        height: 18px;
        line-height: 18px;
        font-size: 12px;
        color: #f2352e;
        background: rgba(242,53,46,.08);
        border-radius: 3px;
    }
    .cart-address-row{
        display: flex;
        gap: 12px;
        margin-bottom: 10px;
    }
    .cart-address-field{
        flex: 1;
        min-width: 0;
    }
    .cart-address-input{
        display: block;
        width: 100%;
        box-sizing: border-box;
        padding: 10px 12px;
        font-family: inherit;
        font-size: 14px;
        line-height: 1.6;
        color: #222;
        background: #fff;
        border: 1px solid #dddee1;
        border-radius: 6px;
        outline: none;
        resize: vertical;
        transition: border-color .2s, box-shadow .2s;
    }
    .cart-address-input::placeholder{
        color: #b4bdc7;
    }
    .cart-address-input:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.12);
    }
    .cart-address-input.invalid{
        border-color: #f2352e;
        box-shadow: 0 0 0 3px rgba(242,53,46,.1);
    }
    .cart-address-error{
        margin-top: 6px;
        font-size: 12px;
        color: #f2352e;
    }
    .cart-control-order-disabled{
        background: #c3ccd6;
    }
    .cart-order-tip{
        padding: 0 32px 24px;
        font-size: 13px;
        color: #f2352e;
        text-align: right;
    }
</style>