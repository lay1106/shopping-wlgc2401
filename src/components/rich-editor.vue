<template>
    <div class="rich-editor">
        <div class="re-toolbar">
            <button type="button" title="加粗" @mousedown.prevent="cmd('bold')"><b>B</b></button>
            <button type="button" title="斜体" @mousedown.prevent="cmd('italic')"><i>I</i></button>
            <button type="button" title="下划线" @mousedown.prevent="cmd('underline')"><u>U</u></button>
            <span class="re-sep"></span>
            <button type="button" title="小标题" @mousedown.prevent="formatBlock('h3')">H 标题</button>
            <button type="button" title="正文段落" @mousedown.prevent="formatBlock('p')">正文</button>
            <button type="button" title="无序列表" @mousedown.prevent="cmd('insertUnorderedList')">• 列表</button>
            <button type="button" title="有序列表" @mousedown.prevent="cmd('insertOrderedList')">1. 列表</button>
            <button type="button" title="引用" @mousedown.prevent="formatBlock('blockquote')">引用</button>
            <span class="re-sep"></span>
            <button type="button" title="插入链接" @mousedown.prevent="insertLink">链接</button>
            <button type="button" title="插入图片" @mousedown.prevent="insertImage">图片</button>
            <button type="button" title="清除选中格式" @mousedown.prevent="removeFormat">清除格式</button>
        </div>
        <div ref="editor"
             class="re-body"
             contenteditable="true"
             :data-placeholder="placeholder"
             @input="onInput"
             @blur="onInput"
             @paste="onPaste"></div>
        <div class="re-tip">
            支持加粗、标题、列表、引用、链接与图片；粘贴内容会转为纯文本，保存时后端会自动过滤 script、on* 事件等危险标签。
        </div>
    </div>
</template>

<script>
    export default {
        name: 'rich-editor',
        props: {
            value: { type: String, default: '' },
            placeholder: { type: String, default: '请输入商品详情内容…' }
        },
        mounted(){
            this.setHtml(this.value);
        },
        watch: {
            value(val){
                const el = this.$refs.editor;
                if(!el) return;
                // 外部重置表单内容（如打开编辑弹窗）时同步到编辑区；正在输入时不打断光标
                if(document.activeElement === el) return;
                const next = String(val || '');
                if(el.innerHTML !== next) this.setHtml(next);
            }
        },
        beforeDestroy(){
            this.$refs.editor = null;
        },
        methods: {
            setHtml(html){
                const el = this.$refs.editor;
                if(el) el.innerHTML = String(html || '');
            },
            onInput(){
                const el = this.$refs.editor;
                if(!el) return;
                this.$emit('input', el.innerHTML);
            },
            focusEditor(){
                const el = this.$refs.editor;
                if(el){
                    el.focus();
                }
                return el;
            },
            cmd(command, arg){
                this.focusEditor();
                try {
                    document.execCommand(command, false, arg === undefined ? null : arg);
                } catch (e) { /* 忽略浏览器不支持的命令 */ }
                this.onInput();
            },
            formatBlock(tag){
                this.focusEditor();
                try {
                    document.execCommand('formatBlock', false, '<' + tag + '>');
                } catch (e) { /* 忽略 */ }
                this.onInput();
            },
            insertLink(){
                this.focusEditor();
                const url = window.prompt('请输入链接地址（以 https:// 或 http:// 开头）', 'https://');
                if(!url) return;
                const clean = String(url).trim();
                if(!/^https?:\/\//i.test(clean)){
                    window.alert('链接地址需以 http:// 或 https:// 开头');
                    return;
                }
                try {
                    document.execCommand('createLink', false, clean);
                } catch (e) { /* 忽略 */ }
                this.onInput();
            },
            insertImage(){
                this.focusEditor();
                const url = window.prompt('请输入图片地址（如 /images/airPods.jpg 或上传后的 /uploads/xxx.jpg）', '/images/');
                if(!url) return;
                const clean = String(url).trim();
                if(!/^(\/images\/[A-Za-z0-9._-]+|\/uploads\/[A-Za-z0-9._-]+|https?:\/\/[^\s"']+)$/.test(clean)){
                    window.alert('图片地址格式有误，仅支持站内图片或 http(s) 图片地址');
                    return;
                }
                try {
                    document.execCommand('insertImage', false, clean);
                } catch (e) { /* 忽略 */ }
                this.onInput();
            },
            removeFormat(){
                this.focusEditor();
                try {
                    document.execCommand('removeFormat');
                } catch (e) { /* 忽略 */ }
                this.onInput();
            },
            onPaste(e){
                // 粘贴时只保留纯文本，避免带入外部页面样式和脚本
                e.preventDefault();
                const text = (e.clipboardData || window.clipboardData).getData('text/plain');
                try {
                    document.execCommand('insertText', false, text);
                } catch (err) {
                    document.execCommand('insertHTML', false, String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
                }
                this.onInput();
            }
        }
    };
</script>

<style scoped>
    .rich-editor{
        border: 1px solid #e3e8ef;
        border-radius: 10px;
        background: #fff;
        overflow: hidden;
    }
    .re-toolbar{
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        padding: 6px 8px;
        background: #f8fafc;
        border-bottom: 1px solid #eef1f5;
    }
    .re-toolbar button{
        height: 28px;
        padding: 0 9px;
        font-size: 12px;
        font-family: inherit;
        color: #4a5a6a;
        background: #fff;
        border: 1px solid #e5eaf1;
        border-radius: 7px;
        cursor: pointer;
        transition: all .15s;
    }
    .re-toolbar button:hover{
        color: #2d8cf0;
        border-color: #9ccfff;
        background: #eef6ff;
    }
    .re-sep{
        width: 1px;
        height: 18px;
        margin: 0 3px;
        background: #e5eaf1;
    }
    .re-body{
        min-height: 120px;
        max-height: 260px;
        padding: 10px 12px;
        font-size: 13.5px;
        line-height: 1.75;
        color: #1f2a37;
        outline: none;
        overflow-y: auto;
        word-break: break-word;
    }
    .re-body:empty::before{
        content: attr(data-placeholder);
        color: #b4bdc7;
        pointer-events: none;
    }
    .re-body >>> h3{
        margin: 8px 0;
        font-size: 15px;
        font-weight: 600;
    }
    .re-body >>> p{ margin: 6px 0; }
    .re-body >>> ul,
    .re-body >>> ol{
        margin: 6px 0;
        padding-left: 22px;
    }
    .re-body >>> blockquote{
        margin: 8px 0;
        padding: 6px 10px;
        color: #7a8794;
        background: #f8fafc;
        border-left: 3px solid #cfe3fa;
    }
    .re-body >>> img{
        max-width: 100%;
        border-radius: 8px;
    }
    .re-body >>> a{ color: #2d8cf0; }
    .re-tip{
        padding: 6px 10px;
        font-size: 11.5px;
        color: #9aa5b1;
        background: #fbfcfd;
        border-top: 1px solid #f0f3f7;
    }
</style>
