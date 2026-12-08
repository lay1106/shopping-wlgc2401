<template>
    <div class="orders">
        <div class="orders-title">我的订单</div>
        <div class="orders-header" v-if="orderList.length">
            <div class="col col-id">订单编号</div>
            <div class="col col-items">商品</div>
            <div class="col col-count">件数</div>
            <div class="col col-amount">应付总额</div>
            <div class="col col-receiver">收货信息</div>
            <div class="col col-time">下单时间</div>
        </div>
        <div class="orders-row" v-for="item in orderList" :key="item.id">
            <div class="col col-id">#{{item.id}}</div>
            <div class="col col-items">{{itemsText(item.items)}}</div>
            <div class="col col-count">{{item.total_count}}</div>
            <div class="col col-amount">￥ {{item.pay_amount}}</div>
            <div class="col col-receiver">
                {{item.receiver}}　{{item.phone}}
                <br>{{item.address}}
            </div>
            <div class="col col-time">{{item.created_at}}</div>
        </div>
        <div class="orders-empty" v-if="!orderList.length">暂无订单</div>
    </div>
</template>

<script>
    import product_data from '../product';
    export default {
        name: "orders",
        data(){
            return {
                orderList: [],
                productList: product_data
            }
        },
        computed: {
            username(){
                return this.$store.state.username;
            }
        },
        methods: {
            //把订单里的商品 id 列表转成"名称 ×数量"文本
            itemsText(items){
                const dict = {};
                this.productList.forEach(p => { dict[p.id] = p; });
                return items.map(i => (dict[i.id] ? dict[i.id].name : i.id) + ' ×' + i.count).join('；');
            },
            loadOrders(){
                fetch('/api/orders?username=' + encodeURIComponent(this.username))
                    .then(res => res.json())
                    .then(data => { this.orderList = data.list || []; });
            }
        },
        created(){
            if(!this.$store.state.loginStatus){
                window.alert('请先登录');
                window.location.href = '/login/login';
                return;
            }
            this.loadOrders();
        }
    }
</script>

<style scoped>
    .orders{
        margin: 32px;
        background: #fff;
        border: 1px solid #dddee1;
        border-radius: 10px;
        overflow: hidden;
    }
    .orders-title{
        padding: 16px 32px;
        border-bottom: 1px solid #dddee1;
        background: #f8f8f9;
    }
    .orders-header,
    .orders-row{
        padding: 12px 32px;
        overflow: hidden;
        font-size: 14px;
        border-bottom: 1px dashed #e9eaec;
    }
    .orders-header{
        background: #eee;
        text-align: center;
    }
    .col{
        float: left;
    }
    .col-id{ width: 10%; }
    .col-items{ width: 26%; }
    .col-count{ width: 8%; text-align: center; }
    .col-amount{ width: 12%; text-align: center; color: #f2352e; }
    .col-receiver{ width: 28%; }
    .col-time{ width: 16%; text-align: right; }
    .orders-empty{
        text-align: center;
        padding: 32px;
    }
</style>
