<template>
    <div class="seller-page">
        <div class="page-head">
            <div>
                <h1>商品管理</h1>
                <p>
                    {{ shopName || '我的店铺' }} · 共 {{ products.length }} 件商品，总库存
                    <b class="stock-total">{{ totalStock }}</b> 件
                    <span class="stock-live" v-if="stockUpdatedText">
                        · 库存每 {{ stockRefreshLabel }}自动刷新（上次 {{ stockUpdatedText }}）
                    </span>
                </p>
            </div>
            <div class="btn primary" @click="openCreate">+ 新增商品</div>
        </div>

        <div class="page-tip" v-if="pageTip">{{ pageTip }}</div>

        <div class="panel">
            <div class="panel-toolbar">
                <div class="toolbar-left">
                    <span class="toolbar-count" v-if="selectedIds.length">已选 <b>{{ selectedIds.length }}</b> 件商品</span>
                    <span class="toolbar-count muted" v-else>勾选商品后可批量改价</span>
                    <span class="toolbar-clear" v-if="selectedIds.length" @click="selectedIds = []">清空选择</span>
                </div>
                <div class="toolbar-right">
                    <span class="btn small primary" :class="{ disabled: !selectedIds.length }"
                          @click="openBatchPrice">批量改价</span>
                </div>
            </div>
            <table class="table" v-if="products.length">
                <thead>
                    <tr>
                        <th style="width:38px">
                            <input type="checkbox" class="row-check" :checked="allChecked"
                                   @change="toggleAll($event.target.checked)">
                        </th>
                        <th style="width:70px">图片</th>
                        <th>商品信息</th>
                        <th style="width:90px">价格</th>
                        <th style="width:126px">库存</th>
                        <th style="width:80px">销量</th>
                        <th style="width:90px">状态</th>
                        <th style="width:150px">操作</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="p in products" :key="p.id" :class="{ 'row-selected': selectedIds.indexOf(p.id) > -1 }">
                        <td>
                            <input type="checkbox" class="row-check" :value="p.id" v-model="selectedIds">
                        </td>
                        <td><img :src="p.image" class="thumb" loading="lazy"></td>
                        <td>
                            <div class="p-name">{{ p.name }}</div>
                            <div class="p-sub">
                                {{ p.brand || '—' }} · {{ p.color }}
                                <span class="p-cat" v-if="p.categoryName">{{ p.categoryName }}</span>
                                <span class="p-policy" :class="p.returnPolicy === 'seven_days' ? 'seven' : 'review'">
                                    {{ p.returnPolicy === 'seven_days' ? '7 天无理由' : '退货需审核' }}
                                </span>
                            </div>
                        </td>
                        <td class="price">
                            <div>¥{{ p.cost }}</div>
                            <div class="p-promo" v-if="p.promo">
                                特惠中 ¥{{ p.promoPrice }}（-{{ p.promo.discountPercent }}%）
                            </div>
                        </td>
                        <td>
                            <span class="stock-pill"
                                  :class="{ low: p.stock > 0 && p.stock <= 5, out: p.stock <= 0 }">
                                库存 {{ p.stock }} 件
                            </span>
                        </td>
                        <td>{{ p.sales }}</td>
                        <td>
                            <span class="badge" :class="p.status === 1 ? 'on' : 'off'">
                                {{ p.status === 1 ? '在售' : '已下架' }}
                            </span>
                        </td>
                        <td class="ops">
                            <span class="op" @click="openEdit(p)">编辑</span>
                            <span class="op" @click="toggleStatus(p)">{{ p.status === 1 ? '下架' : '上架' }}</span>
                            <span class="op danger" @click="askDelete(p)">删除</span>
                        </td>
                    </tr>
                </tbody>
            </table>
            <div class="empty" v-if="loaded && !products.length">还没有商品，点击右上角「+ 新增商品」添加第一件商品</div>
            <div class="empty" v-if="!loaded">加载中…</div>
        </div>

        <!-- 新增 / 编辑弹窗 -->
        <div class="mask" v-if="showForm" @click.self="closeForm">
            <div class="dialog">
                <div class="dialog-title">{{ form.id ? '编辑商品' : '新增商品' }}</div>
                <div class="dialog-body">
                    <div class="row">
                        <div class="col">
                            <div class="label">商品名称 <span class="req">必填</span></div>
                            <input class="input" v-model="form.name" maxlength="80" placeholder="如 AirPods">
                        </div>
                        <div class="col">
                            <div class="label">品牌</div>
                            <input class="input" v-model="form.brand" placeholder="如 Apple">
                        </div>
                    </div>
                    <div class="row">
                        <div class="col">
                            <div class="label">商品分类 <span class="req">必填</span></div>
                            <select class="input" v-model="form.categoryId">
                                <option value="" disabled>请选择分类</option>
                                <option v-if="form.categoryId && !categoryIdValid" :value="form.categoryId">当前分类（未匹配）</option>
                                <optgroup v-for="c in categories" :key="'opt-' + c.id" :label="c.icon ? c.icon + ' ' + c.name : c.name">
                                    <option v-for="ch in c.children" :key="'opt-ch-' + ch.id" :value="ch.id">{{ ch.name }}</option>
                                </optgroup>
                            </select>
                            <div class="label-tip">买家可在列表页按一级 / 二级分类筛选，建议选到二级分类</div>
                        </div>
                        <div class="col">
                            <div class="label">颜色</div>
                            <input class="input" v-model="form.color" placeholder="白色 / 黑色 / 灰色">
                        </div>
                    </div>
                    <div class="row">
                        <div class="col">
                            <div class="label">价格（元） <span class="req">必填</span></div>
                            <input class="input" type="number" min="0" v-model="form.cost" placeholder="如 599">
                        </div>
                        <div class="col">
                            <div class="label">
                                库存（件） <span class="req">必填</span>
                                <span class="label-tip">每 {{ stockRefreshLabel }}随机刷新</span>
                            </div>
                            <input class="input" type="number" min="0" step="1" v-model="form.stock" placeholder="如 30">
                        </div>
                    </div>
                    <div class="row">
                        <div class="col">
                            <div class="label">商品主图 <span class="req">必填</span></div>
                            <select class="input" v-model="form.image">
                                <option value="" disabled>请选择图片</option>
                                <option v-for="img in images" :key="img.url" :value="img.url">{{ img.name }}</option>
                            </select>
                        </div>
                        <div class="col preview-col">
                            <img v-if="form.image" :src="form.image" class="preview">
                            <span v-else class="preview-empty">图片预览</span>
                        </div>
                    </div>
                    <div class="label">多图轮播（详情页图集，最多 8 张，主图会自动排在第一位）</div>
                    <div class="gallery-box">
                        <div class="gallery-list" v-if="form.images.length">
                            <div class="gallery-item" v-for="(img, idx) in form.images" :key="'g-' + idx + img"
                                 :class="{ primary: img === form.image }">
                                <img :src="img" :alt="'轮播图 ' + (idx + 1)">
                                <span class="gallery-flag" v-if="img === form.image">主图</span>
                                <button type="button" class="gallery-del" title="移除"
                                        @click="removeGalleryImage(idx)">×</button>
                            </div>
                        </div>
                        <div class="gallery-empty" v-else>暂无轮播图，从右侧选择图片添加</div>
                        <select class="input gallery-add" v-model="galleryPick" @change="addGalleryImage">
                            <option value="">+ 添加一张图片…</option>
                            <option v-for="img in images" :key="'ga-' + img.url" :value="img.url">{{ img.name }}</option>
                        </select>
                    </div>
                    <div class="label">商品简介</div>
                    <textarea class="input" rows="3" v-model="form.desc" placeholder="用于详情页「产品介绍」"></textarea>
                    <div class="label">商品详情（富文本，显示在详情页「产品介绍」下方）</div>
                    <rich-editor v-model="form.detailHtml" placeholder="可编辑标题、卖点列表、细节图、温馨提示等…"></rich-editor>
                    <div class="row">
                        <div class="col">
                            <div class="label">卖点标签（每行一条）</div>
                            <textarea class="input" rows="4" v-model="form.specsText" placeholder="每行一条，如：W1 芯片，开盖即连"></textarea>
                        </div>
                        <div class="col">
                            <div class="label">规格参数（每行「键:值」）</div>
                            <textarea class="input" rows="4" v-model="form.paramsText" placeholder="每行一条，如：品牌:Apple"></textarea>
                        </div>
                    </div>
                    <div class="row">
                        <div class="col">
                            <div class="label">售后政策 <span class="req">必填</span></div>
                            <select class="input" v-model="form.returnPolicy">
                                <option value="seller_review">退货需商家同意（买家申请后由卖家审核）</option>
                                <option value="seven_days">七天无理由退货（签收 7 天内自动通过、极速退款）</option>
                            </select>
                            <div class="label-tip policy-tip">
                                {{ form.returnPolicy === 'seven_days'
                                    ? '详情页/商品卡会标注「7 天无理由退货」，整单都是该政策时买家申请退货将自动通过并回补库存。'
                                    : '详情页会标注「退货需商家同意」，买家申请退货后进入「退货审核」由卖家同意或驳回。' }}
                            </div>
                        </div>
                    </div>
                    <div class="form-error" v-if="formError">{{ formError }}</div>
                </div>
                <div class="dialog-foot">
                    <span class="btn ghost" @click="closeForm">取消</span>
                    <span class="btn primary" :class="{ disabled: saving }" @click="saveForm">
                        {{ saving ? '保存中…' : '保存' }}
                    </span>
                </div>
            </div>
        </div>

        <!-- 批量改价弹窗 -->
        <div class="mask" v-if="showBatch" @click.self="closeBatch">
            <div class="dialog small">
                <div class="dialog-title">批量改价（已选 {{ selectedIds.length }} 件）</div>
                <div class="dialog-body">
                    <div class="label">调价方式</div>
                    <select class="input" v-model="batch.mode" @change="batchError = ''">
                        <option value="percent">按百分比调价（正数涨价，负数降价）</option>
                        <option value="delta">加减固定金额（正数加价，负数减价）</option>
                        <option value="set">统一设为固定价格</option>
                    </select>
                    <div class="label batch-label">{{ batchValueLabel }}</div>
                    <input class="input" type="number" v-model="batch.value"
                           :placeholder="batchValuePlaceholder" @input="batchError = ''">
                    <p class="batch-tip">{{ batchPreviewTip }}</p>
                    <p class="batch-tip warn" v-if="hasPromoSelected">
                        选中的商品中有正在参加限时特惠的，原价调整后特惠价会按活动折扣自动重算。
                    </p>
                    <div class="form-error" v-if="batchError">{{ batchError }}</div>
                </div>
                <div class="dialog-foot">
                    <span class="btn ghost" @click="closeBatch">取消</span>
                    <span class="btn primary" :class="{ disabled: saving }" @click="submitBatch">
                        {{ saving ? '处理中…' : '确认改价' }}
                    </span>
                </div>
            </div>
        </div>

        <!-- 删除确认弹窗 -->
        <div class="mask" v-if="deleteTarget" @click.self="deleteTarget = null">
            <div class="dialog small">
                <div class="dialog-title">删除商品</div>
                <div class="dialog-body">
                    <p class="confirm-text">确定删除「{{ deleteTarget.name }}」吗？删除后买家将看不到该商品。</p>
                    <div class="form-error" v-if="formError">{{ formError }}</div>
                </div>
                <div class="dialog-foot">
                    <span class="btn ghost" @click="deleteTarget = null">取消</span>
                    <span class="btn danger" :class="{ disabled: saving }" @click="confirmDelete">确认删除</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
    import { api, handleUnauthorized } from '../../api';
    import util from '../../util';
    import RichEditor from '../../components/rich-editor.vue';
    export default {
        name: "seller-products",
        components: { RichEditor },
        data(){
            return {
                products: [],
                images: [],
                categories: [],
                galleryPick: '',
                loaded: false,
                pageTip: '',
                showForm: false,
                saving: false,
                formError: '',
                deleteTarget: null,
                form: {
                    id: null, name: '', brand: '', categoryId: '', cost: '', stock: '',
                    color: '白色', image: '', images: [], desc: '', detailHtml: '',
                    specsText: '', paramsText: '', returnPolicy: 'seller_review'
                },
                // 库存自动刷新信息（由接口返回）
                stockUpdatedAt: 0,
                stockRefreshSeconds: 1200,
                stockTimer: null,
                // 批量改价
                selectedIds: [],
                showBatch: false,
                batch: { mode: 'percent', value: '' },
                batchError: ''
            }
        },
        created(){
            this.fetchProducts();
            this.fetchImages();
            this.fetchCategories();
            // 定时同步库存，服务端随机刷新后这里能及时看到变化
            this.restartStockTimer();
        },
        beforeDestroy(){
            if(this.stockTimer) clearInterval(this.stockTimer);
        },
        computed: {
            shopName(){
                return this.$store.state.shopName || '';
            },
            stockRefreshLabel(){
                return util.refreshLabel(this.stockRefreshSeconds);
            },
            totalStock(){
                return this.products.reduce((sum, p) => sum + (Number(p.stock) || 0), 0);
            },
            categoryIdValid(){
                const id = Number(this.form.categoryId);
                if(!id) return false;
                return this.categories.some(c => c.id === id || (c.children || []).some(ch => ch.id === id));
            },
            allChecked(){
                return this.products.length > 0 && this.products.every(p => this.selectedIds.indexOf(p.id) > -1);
            },
            selectedProducts(){
                return this.products.filter(p => this.selectedIds.indexOf(p.id) > -1);
            },
            hasPromoSelected(){
                return this.selectedProducts.some(p => !!p.promo);
            },
            batchValueLabel(){
                if(this.batch.mode === 'percent') return '调价幅度（%）';
                if(this.batch.mode === 'delta') return '加减金额（元）';
                return '统一价格（元）';
            },
            batchValuePlaceholder(){
                if(this.batch.mode === 'percent') return '如 10 表示涨价 10%，-10 表示降价 10%';
                if(this.batch.mode === 'delta') return '如 20 表示加价 20 元，-5 表示减价 5 元';
                return '如 99 表示全部改为 99 元';
            },
            batchPreviewTip(){
                const first = this.selectedProducts[0];
                if(!first) return '请先勾选商品';
                const raw = this.batch.value;
                if(raw === '' || !Number.isFinite(Number(raw))){
                    if(this.batch.mode === 'percent') return '按百分比调整商品原价，改价后价格最低为 ¥0.01。';
                    if(this.batch.mode === 'delta') return '在原价基础上直接加减固定金额，改价后价格最低为 ¥0.01。';
                    return '把选中商品的价格统一改为填写的金额。';
                }
                const v = Number(raw);
                const oldPrice = Number(first.cost) || 0;
                let next;
                if(this.batch.mode === 'percent') next = oldPrice * (1 + v / 100);
                else if(this.batch.mode === 'delta') next = oldPrice + v;
                else next = v;
                next = Math.round(next * 100) / 100;
                if(!(next >= 0.01)) next = 0.01;
                return '示例：「' + first.name + '」原价 ¥' + oldPrice + ' → 改价后 ¥' + next
                    + (this.selectedIds.length > 1 ? '（其余选中商品按同样规则计算）' : '');
            },
            stockUpdatedText(){
                const ts = Number(this.stockUpdatedAt) || 0;
                if(!ts) return '';
                const d = new Date(ts);
                const p = n => (n < 10 ? '0' + n : '' + n);
                return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
            }
        },
        methods: {
            // 按库存刷新间隔的约 1/4 轮询（10~60 秒一次），刷新后页面能及时同步
            restartStockTimer(){
                if(this.stockTimer) clearInterval(this.stockTimer);
                const seconds = Math.max(5, Number(this.stockRefreshSeconds) || 1200);
                const pollSeconds = Math.max(10, Math.min(60, Math.floor(seconds / 4) || 10));
                this.stockTimer = setInterval(() => this.fetchProducts(true), pollSeconds * 1000);
            },
            emptyForm(){
                const firstChild = this.categories.reduce((found, c) => {
                    if(found) return found;
                    return (c.children && c.children[0]) ? c.children[0].id : '';
                }, '');
                return {
                    id: null, name: '', brand: '', categoryId: firstChild || (this.categories[0] ? this.categories[0].id : ''),
                    cost: '', stock: '', color: '白色', image: '', images: [], desc: '', detailHtml: '',
                    specsText: '', paramsText: '', returnPolicy: 'seller_review'
                };
            },
            fetchCategories(){
                api('/api/categories').then(result => {
                    if(result.ok) this.categories = result.data.categories || [];
                }).catch(() => {});
            },
            addGalleryImage(){
                const url = this.galleryPick;
                this.galleryPick = '';
                if(!url) return;
                const list = this.form.images || [];
                if(list.indexOf(url) > -1){
                    this.formError = '这张图片已经在轮播图里了';
                    return;
                }
                if(list.length >= 8){
                    this.formError = '轮播图最多 8 张';
                    return;
                }
                this.formError = '';
                this.form.images = list.concat([url]);
            },
            removeGalleryImage(index){
                const list = (this.form.images || []).slice();
                list.splice(index, 1);
                this.form.images = list;
            },
            fetchProducts(silent){
                api('/api/seller/products').then(result => {
                    this.loaded = true;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        if(!silent) this.pageTip = result.data.message || '加载失败';
                        return;
                    }
                    this.products = result.data.products || [];
                    if(result.data.stockUpdatedAt) this.stockUpdatedAt = result.data.stockUpdatedAt;
                    if(result.data.stockRefreshSeconds && Number(result.data.stockRefreshSeconds) !== Number(this.stockRefreshSeconds)){
                        this.stockRefreshSeconds = result.data.stockRefreshSeconds;
                        this.restartStockTimer();
                    }
                }).catch(() => {
                    this.loaded = true;
                    if(!silent) this.pageTip = '网络异常，请确认后端服务已启动';
                });
            },
            fetchImages(){
                api('/api/seller/images').then(result => {
                    if(handleUnauthorized(result)) return;
                    if(result.ok){
                        this.images = result.data.images || [];
                    }
                }).catch(() => {});
            },
            openCreate(){
                this.form = this.emptyForm();
                if(this.images.length){
                    this.form.image = this.images[0].url;
                    this.form.images = [this.images[0].url];
                }
                this.galleryPick = '';
                this.formError = '';
                this.pageTip = '';
                this.showForm = true;
            },
            openEdit(p){
                const imgs = (Array.isArray(p.images) && p.images.length) ? p.images.slice() : [p.image].filter(Boolean);
                this.form = {
                    id: p.id,
                    name: p.name,
                    brand: p.brand || '',
                    categoryId: p.categoryId || '',
                    cost: p.cost,
                    stock: p.stock,
                    color: p.color || '',
                    image: p.image || '',
                    images: imgs,
                    desc: p.desc || '',
                    detailHtml: p.detailHtml || '',
                    specsText: (p.specs || []).join('\n'),
                    paramsText: (p.params || []).map(x => x.k + ':' + x.v).join('\n'),
                    returnPolicy: p.returnPolicy === 'seven_days' ? 'seven_days' : 'seller_review'
                };
                this.galleryPick = '';
                this.formError = '';
                this.pageTip = '';
                this.showForm = true;
            },
            closeForm(){
                if(this.saving) return;
                this.showForm = false;
            },
            saveForm(){
                if(this.saving) return;
                this.formError = '';

                if(!String(this.form.name || '').trim()){
                    this.formError = '请填写商品名称';
                    return;
                }
                if(this.form.cost === '' || !(Number(this.form.cost) >= 0)){
                    this.formError = '请填写正确的价格';
                    return;
                }
                const stockNum = Number(this.form.stock);
                if(this.form.stock === '' || !(stockNum >= 0) || Math.floor(stockNum) !== stockNum){
                    this.formError = '库存必须是不小于 0 的整数';
                    return;
                }
                if(!this.form.image){
                    this.formError = '请选择商品图片';
                    return;
                }
                if(!this.form.categoryId){
                    this.formError = '请选择商品分类';
                    return;
                }

                //轮播图：主图固定放在第一张，其余去重
                const gallery = [this.form.image];
                (this.form.images || []).forEach(u => {
                    if(u && gallery.indexOf(u) < 0) gallery.push(u);
                });

                const payload = {
                    name: this.form.name,
                    brand: this.form.brand,
                    categoryId: Number(this.form.categoryId),
                    cost: Number(this.form.cost),
                    stock: stockNum,
                    color: this.form.color,
                    image: this.form.image,
                    images: gallery,
                    desc: this.form.desc,
                    detailHtml: this.form.detailHtml,
                    specs: this.form.specsText,
                    params: this.form.paramsText,
                    returnPolicy: this.form.returnPolicy === 'seven_days' ? 'seven_days' : 'seller_review'
                };
                const isEdit = !!this.form.id;
                this.saving = true;
                api(isEdit ? '/api/seller/products/' + this.form.id : '/api/seller/products', {
                    method: isEdit ? 'PUT' : 'POST',
                    body: JSON.stringify(payload)
                }).then(result => {
                    this.saving = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.formError = result.data.message || '保存失败';
                        return;
                    }
                    this.showForm = false;
                    this.pageTip = result.data.message || '保存成功';
                    this.fetchProducts();
                }).catch(() => {
                    this.saving = false;
                    this.formError = '网络异常，请稍后重试';
                });
            },
            toggleAll(checked){
                this.selectedIds = checked ? this.products.map(p => p.id) : [];
            },
            openBatchPrice(){
                if(!this.selectedIds.length){
                    this.pageTip = '请先勾选要改价的商品';
                    return;
                }
                if(this.saving) return;
                this.batch = { mode: 'percent', value: '' };
                this.batchError = '';
                this.showBatch = true;
            },
            closeBatch(){
                if(this.saving) return;
                this.showBatch = false;
                this.batchError = '';
            },
            submitBatch(){
                if(this.saving) return;
                this.batchError = '';
                if(!this.selectedIds.length){
                    this.batchError = '请先勾选要改价的商品';
                    return;
                }
                const raw = this.batch.value;
                if(raw === '' || !Number.isFinite(Number(raw))){
                    this.batchError = '请填写正确的改价数值';
                    return;
                }
                const value = Number(raw);
                if(this.batch.mode === 'percent' && (value === 0 || value <= -100 || value > 1000)){
                    this.batchError = '调价百分比需在 -99 ~ 1000 之间，且不能为 0';
                    return;
                }
                if(this.batch.mode === 'set' && !(value > 0)){
                    this.batchError = '统一价格必须大于 0';
                    return;
                }
                this.saving = true;
                api('/api/seller/products/batch-price', {
                    method: 'POST',
                    body: JSON.stringify({
                        ids: this.selectedIds.slice(),
                        mode: this.batch.mode,
                        value: value
                    })
                }).then(result => {
                    this.saving = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.batchError = result.data.message || '批量改价失败';
                        return;
                    }
                    this.showBatch = false;
                    this.selectedIds = [];
                    this.pageTip = result.data.message || '批量改价成功';
                    this.fetchProducts();
                }).catch(() => {
                    this.saving = false;
                    this.batchError = '网络异常，请稍后重试';
                });
            },
            toggleStatus(p){
                api('/api/seller/products/' + p.id + '/status', {
                    method: 'PATCH',
                    body: JSON.stringify({ status: p.status === 1 ? 0 : 1 })
                }).then(result => {
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.pageTip = result.data.message || '操作失败';
                        return;
                    }
                    this.pageTip = result.data.message || '操作成功';
                    this.fetchProducts();
                }).catch(() => {
                    this.pageTip = '网络异常，请稍后重试';
                });
            },
            askDelete(p){
                this.formError = '';
                this.deleteTarget = p;
            },
            confirmDelete(){
                if(!this.deleteTarget || this.saving) return;
                this.saving = true;
                api('/api/seller/products/' + this.deleteTarget.id, {
                    method: 'DELETE'
                }).then(result => {
                    this.saving = false;
                    if(handleUnauthorized(result)) return;
                    if(!result.ok){
                        this.formError = result.data.message || '删除失败';
                        return;
                    }
                    this.pageTip = result.data.message || '商品已删除';
                    this.deleteTarget = null;
                    this.fetchProducts();
                }).catch(() => {
                    this.saving = false;
                    this.formError = '网络异常，请稍后重试';
                });
            }
        }
    }
</script>

<style scoped>
    .seller-page{
        margin: 24px;
        padding-bottom: 24px;
    }
    .page-head{
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 14px;
    }
    .page-head h1{
        font-size: 20px;
        font-weight: 600;
        color: #1f2a37;
    }
    .page-head p{
        margin-top: 6px;
        font-size: 13px;
        color: #8b96a3;
        line-height: 1.6;
    }
    .stock-total{
        color: #2d8cf0;
        font-weight: 700;
    }
    .stock-live{
        color: #7aa7d6;
    }
    .stock-pill{
        display: inline-block;
        padding: 3px 9px;
        font-size: 12.5px;
        font-weight: 600;
        color: #0f8a4d;
        background: #eaf7f0;
        border: 1px solid #c9ecda;
        border-radius: 999px;
        white-space: nowrap;
    }
    .stock-pill.low{
        color: #c2410c;
        background: #fff3e6;
        border-color: #ffd9b8;
    }
    .stock-pill.out{
        color: #d92d20;
        background: #fef3f2;
        border-color: #fde2df;
    }
    .label-tip{
        float: right;
        font-size: 11px;
        color: #b0b9c3;
    }
    .page-tip{
        margin-bottom: 12px;
        padding: 10px 14px;
        font-size: 13px;
        color: #0f8a4d;
        background: #eefaf2;
        border: 1px solid #d5f2e2;
        border-radius: 6px;
    }
    .panel{
        background: #fff;
        border: 1px solid #eef1f5;
        border-radius: 10px;
        overflow: hidden;
    }
    .table{
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
    }
    .table th{
        padding: 12px;
        text-align: left;
        font-weight: 400;
        color: #7a8794;
        background: #f7f9fc;
        border-bottom: 1px solid #eef1f5;
        white-space: nowrap;
    }
    .table td{
        padding: 12px;
        color: #3c4854;
        border-bottom: 1px solid #f1f4f8;
        vertical-align: middle;
    }
    .table tr:last-child td{
        border-bottom: none;
    }
    .thumb{
        width: 48px;
        height: 48px;
        object-fit: contain;
        border: 1px solid #eef1f5;
        border-radius: 6px;
        background: #fafbfc;
    }
    .p-name{
        font-size: 14px;
        color: #222;
        margin-bottom: 3px;
    }
    .p-sub{
        font-size: 12px;
        color: #9aa5b1;
    }
    .price{
        color: #f2352e;
        font-size: 14px;
    }
    .low{
        padding: 2px 6px;
        color: #f2352e;
        background: #fef3f2;
        border-radius: 4px;
        font-weight: 600;
    }
    .badge{
        display: inline-block;
        padding: 2px 10px;
        font-size: 12px;
        border-radius: 12px;
    }
    .badge.on{ color: #0f8a4d; background: #eaf7f0; border: 1px solid #bfe6d2; }
    .badge.off{ color: #77828f; background: #f1f3f6; border: 1px solid #dde2e8; }
    .ops{
        white-space: nowrap;
    }
    .op{
        margin-right: 12px;
        font-size: 13px;
        color: #2d8cf0;
        cursor: pointer;
    }
    .op:hover{
        text-decoration: underline;
    }
    .op.danger{
        color: #f2352e;
        margin-right: 0;
    }
    .empty{
        padding: 48px 0;
        text-align: center;
        color: #8b96a3;
    }
    /* 通用按钮 */
    .btn{
        display: inline-block;
        padding: 9px 20px;
        font-size: 13px;
        border-radius: 7px;
        cursor: pointer;
        user-select: none;
        transition: opacity .18s, filter .18s;
    }
    .btn:hover{
        filter: brightness(1.03);
    }
    .btn.primary{
        color: #fff;
        background: #2d8cf0;
    }
    .btn.ghost{
        color: #5c6b77;
        background: #f5f7fa;
        border: 1px solid #e2e7ed;
    }
    .btn.danger{
        color: #fff;
        background: #f2352e;
    }
    .btn.disabled{
        opacity: .6;
        cursor: not-allowed;
    }
    /* 弹窗 */
    .mask{
        position: fixed;
        top: 0; left: 0; right: 0; bottom: 0;
        z-index: 99;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(17, 24, 39, .45);
        padding: 20px;
    }
    .dialog{
        width: 640px;
        max-width: 100%;
        max-height: 92vh;
        overflow-y: auto;
        background: #fff;
        border-radius: 12px;
        box-shadow: 0 20px 50px rgba(0,0,0,.2);
    }
    .dialog.small{
        width: 400px;
    }
    .dialog-title{
        padding: 18px 24px;
        font-size: 16px;
        color: #222;
        border-bottom: 1px solid #eef1f5;
    }
    .dialog-body{
        padding: 18px 24px;
    }
    .dialog-foot{
        display: flex;
        justify-content: flex-end;
        padding: 0 24px 20px;
    }
    .dialog-foot .btn{
        margin-left: 10px;
    }
    .row{
        display: flex;
        gap: 12px;
        margin-bottom: 12px;
    }
    .col{
        flex: 1;
        min-width: 0;
    }
    .preview-col{
        flex: 0 0 110px;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        min-height: 76px;
    }
    .preview{
        width: 86px;
        height: 86px;
        object-fit: contain;
        border: 1px solid #eef1f5;
        border-radius: 8px;
        background: #fafbfc;
    }
    .preview-empty{
        font-size: 12px;
        color: #b4bdc7;
        padding-bottom: 8px;
    }
    .label{
        margin-bottom: 6px;
        font-size: 13px;
        color: #5c6b77;
    }
    .req{
        margin-left: 4px;
        padding: 0 5px;
        font-size: 11px;
        color: #f2352e;
        background: rgba(242,53,46,.08);
        border-radius: 3px;
    }
    .input{
        display: block;
        width: 100%;
        box-sizing: border-box;
        padding: 9px 12px;
        margin-bottom: 4px;
        font-family: inherit;
        font-size: 13px;
        line-height: 1.6;
        color: #222;
        background: #fff;
        border: 1px solid #dddee1;
        border-radius: 6px;
        outline: none;
        resize: vertical;
        transition: border-color .2s, box-shadow .2s;
    }
    select.input{
        height: 38px;
    }
    .input:focus{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 3px rgba(45,140,240,.12);
    }
    .form-error{
        margin-top: 8px;
        padding: 9px 12px;
        font-size: 13px;
        color: #d92d20;
        background: #fef3f2;
        border: 1px solid #fde2df;
        border-radius: 6px;
    }
    .confirm-text{
        font-size: 13px;
        line-height: 1.8;
        color: #5c6b77;
    }
    /* 批量操作工具栏 */
    .panel-toolbar{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 14px;
        background: #fafbfd;
        border-bottom: 1px solid #eef1f5;
    }
    .toolbar-left{
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 13px;
        color: #3c4854;
    }
    .toolbar-count b{
        color: #2d8cf0;
        font-size: 14px;
    }
    .toolbar-count.muted{ color: #9aa5b1; }
    .toolbar-clear{
        font-size: 12.5px;
        color: #2d8cf0;
        cursor: pointer;
    }
    .toolbar-clear:hover{ text-decoration: underline; }
    .btn.small{
        padding: 6px 16px;
        font-size: 12.5px;
    }
    .row-check{
        width: 15px;
        height: 15px;
        accent-color: #2d8cf0;
        cursor: pointer;
        vertical-align: middle;
    }
    .row-selected td{
        background: #f5faff;
    }
    .p-policy{
        display: inline-block;
        margin-left: 6px;
        padding: 1px 6px;
        font-size: 10.5px;
        line-height: 15px;
        border-radius: 999px;
        vertical-align: 1px;
    }
    .p-policy.seven{
        color: #0f8a4d;
        background: #eefaf2;
        border: 1px solid #cdeedb;
    }
    .p-policy.review{
        color: #b25a08;
        background: #fff6e8;
        border: 1px solid #ffe2bf;
    }
    .policy-tip{
        margin-top: 6px;
        line-height: 1.55;
    }
    .p-promo{
        margin-top: 3px;
        font-size: 11px;
        color: #e85510;
        white-space: nowrap;
    }
    .batch-label{ margin-top: 12px; }
    .batch-tip{
        margin: 8px 0 0;
        padding: 8px 10px;
        font-size: 12px;
        line-height: 1.7;
        color: #1f6fd0;
        background: #f3f8ff;
        border: 1px solid #cfe2fb;
        border-radius: 6px;
    }
    .batch-tip.warn{
        margin-top: 6px;
        color: #b26a00;
        background: #fff8ea;
        border-color: #ffe2a8;
    }
    @media (max-width: 640px){
        .seller-page{ margin: 12px; }
        .page-head{ flex-direction: column; align-items: flex-start; }
        .page-head .btn{ margin-top: 10px; }
        .row{ flex-direction: column; }
        .panel{ overflow-x: auto; }
        .panel-toolbar{ padding: 8px 10px; }
    }

    .p-cat{
        display: inline-block;
        margin-left: 5px;
        padding: 1px 7px;
        font-size: 11px;
        color: #2d6cdf;
        background: #eef4ff;
        border-radius: 999px;
    }
    .gallery-box{
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 8px;
        margin-bottom: 12px;
        padding: 10px;
        background: #f8fafc;
        border: 1px dashed #dbe3ec;
        border-radius: 10px;
    }
    .gallery-list{
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        width: 100%;
    }
    .gallery-item{
        position: relative;
        width: 64px;
        height: 64px;
        background: #fff;
        border: 1.5px solid #e5eaf1;
        border-radius: 9px;
        overflow: hidden;
    }
    .gallery-item.primary{
        border-color: #2d8cf0;
        box-shadow: 0 0 0 2px rgba(45,140,240,.14);
    }
    .gallery-item img{
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
    }
    .gallery-flag{
        position: absolute;
        left: 0;
        bottom: 0;
        padding: 1px 5px;
        font-size: 10px;
        color: #fff;
        background: rgba(45,140,240,.9);
        border-radius: 0 6px 0 0;
    }
    .gallery-del{
        position: absolute;
        right: 2px;
        top: 2px;
        width: 16px;
        height: 16px;
        line-height: 14px;
        padding: 0;
        font-size: 12px;
        color: #fff;
        background: rgba(31,42,55,.6);
        border: none;
        border-radius: 50%;
        cursor: pointer;
    }
    .gallery-del:hover{
        background: #e5484d;
    }
    .gallery-empty{
        flex: 1;
        min-width: 140px;
        font-size: 12px;
        color: #9aa5b1;
        line-height: 34px;
    }
    .gallery-add{
        width: 190px !important;
        height: 32px !important;
    }
</style>
