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
        <div class="cart-promotion" v-show="cartList.length">
            <span>使用优惠券</span>
            <input type="text" v-model="promotionCode">
            <span class="cart-control-promotion"
                  @click="handleCheckCode">验证</span>
        </div>
        <!-- 收货地址：结算前必须选择 -->
        <div class="cart-address" v-show="cartList.length">
            <div class="cart-address-title">收货地址</div>
            <div class="cart-address-list">
                <div class="cart-address-item"
                     v-for="item in addressList"
                     :key="item.id"
                     :class="{active: item.id === selectedAddressId}"
                     @click="selectedAddressId = item.id">
                    <div>{{item.name}}　{{item.phone}}</div>
                    <div class="cart-address-detail">{{item.address}}</div>
                    <span class="cart-address-delete"
                          @click.stop="handleDeleteAddress(item.id)">删除</span>
                </div>
                <div class="cart-address-item cart-address-add"
                     @click="showAddressForm = !showAddressForm">
                    + 新增地址
                </div>
            </div>
            <div class="cart-address-form" v-if="showAddressForm">
                <input type="text" v-model="addrForm.name" placeholder="收货人姓名">
                <input type="text" v-model="addrForm.phone" placeholder="联系电话">
                <input type="text" v-model="addrForm.address" placeholder="详细地址">
                <span class="cart-control-promotion" @click="handleSaveAddress">保存</span>
            </div>
        </div>
        <div class="cart-footer" v-show="cartList.length">
            <div class="cart-footer-desc">
                共计 <span>{{countAll}}</span>
            </div>
            <div class="cart-footer-desc">
                应付总额 <span>{{costAll - promotion}}</span>
                <br>
                <template v-if="promotion">
                    (优惠<span>￥ {{promotion}} </span>)
                </template>
            </div>
            <div class="cart-footer-desc">
                <div class="cart-control-order"
                     @click="handleOrder">现在结算</div>
            </div>
        </div>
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
                //收货地址相关
                addressList: [],
                selectedAddressId: null,
                showAddressForm: false,
                addrForm: { name: '', phone: '', address: '' }
            }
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
            //当前用户名
            username(){
                return this.$store.state.username;
            },
            //当前选中的收货地址
            selectedAddress(){
                return this.addressList.find(item => item.id === this.selectedAddressId) || null;
            }
        },
        created(){
            //进入购物车页时加载当前用户的收货地址
            this.loadAddresses();
        },
        methods: {
            //提交订单：携带收货地址，订单写入数据库
            handleOrder(){
                if(!this.selectedAddress){
                    window.alert('请先选择收货地址');
                    return;
                }
                const order = {
                    username: this.username,
                    items: this.cartList.map(item => ({ id: item.id, count: item.count })),
                    totalCount: this.countAll,
                    productAmount: this.costAll,
                    promotion: this.promotion,
                    payAmount: this.costAll - this.promotion,
                    receiver: this.selectedAddress.name,
                    phone: this.selectedAddress.phone,
                    address: this.selectedAddress.address
                };
                fetch('/api/orders', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(order)
                }).then(res => res.json()).then(data => {
                    if(!data.ok){
                        window.alert(data.message || '下单失败');
                        return;
                    }
                    this.$store.commit('emptyCart');
                    this.promotion = 0;
                    this.promotionCode = '';
                    window.alert('下单成功，订单编号：' + data.orderId);
                }).catch(() => {
                    window.alert('下单服务不可用，请确认后端服务已启动');
                });
            },
            //加载当前用户的收货地址
            loadAddresses(){
                if(!this.username) return;
                fetch('/api/addresses?username=' + encodeURIComponent(this.username))
                    .then(res => res.json())
                    .then(data => {
                        this.addressList = data.list || [];
                        if(this.selectedAddressId &&
                           !this.addressList.some(item => item.id === this.selectedAddressId)){
                            this.selectedAddressId = null;
                        }
                    });
            },
            //保存新地址到数据库
            handleSaveAddress(){
                if(!this.addrForm.name || !this.addrForm.phone || !this.addrForm.address){
                    window.alert('收货人、电话、详细地址不能为空');
                    return;
                }
                fetch('/api/addresses', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(Object.assign({ username: this.username }, this.addrForm))
                }).then(res => res.json()).then(data => {
                    if(!data.ok){
                        window.alert(data.message || '保存失败');
                        return;
                    }
                    this.addrForm = { name: '', phone: '', address: '' };
                    this.showAddressForm = false;
                    this.loadAddresses();
                });
            },
            //删除地址
            handleDeleteAddress(id){
                fetch('/api/addresses/' + id, { method: 'DELETE' })
                    .then(() => this.loadAddresses());
            },
            //验证优惠码，使用ccylovehs代替优惠券字符串
            handleCheckCode(){
                if(this.promotionCode === ''){
                    window.alert('请输入优惠码');
                    return;
                }
                if(this.promotionCode !== 'ccylovehs'){
                    window.alert('优惠码输入错误');
                    return;
                }
                this.promotion = 500;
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
    .cart-address{
        padding: 16px 32px;
        border-top: 1px solid #dddee1;
    }
    .cart-address-title{
        font-size: 14px;
        margin-bottom: 12px;
    }
    .cart-address-list{
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
    }
    .cart-address-item{
        position: relative;
        width: 220px;
        padding: 10px 12px;
        font-size: 13px;
        border: 1px solid #dddee1;
        border-radius: 6px;
        cursor: pointer;
        line-height: 20px;
    }
    .cart-address-item.active{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 1px #2d8cf0 inset;
    }
    .cart-address-detail{
        color: #8086a0;
        margin-top: 4px;
    }
    .cart-address-delete{
        position: absolute;
        top: 8px;
        right: 10px;
        color: #c5c8ce;
        font-size: 12px;
    }
    .cart-address-delete:hover{
        color: #f2352e;
    }
    .cart-address-add{
        display: flex;
        align-items: center;
        justify-content: center;
        color: #2d8cf0;
        border-style: dashed;
    }
    .cart-address-form{
        margin-top: 12px;
    }
    .cart-address-form input{
        width: 200px;
        margin-right: 8px;
        padding: 6px 8px;
        border: 1px solid #dddee1;
        border-radius: 4px;
    }
</style>