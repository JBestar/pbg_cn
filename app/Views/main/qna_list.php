<style>
    .qna-wait td{font-weight:700;background:#fff6e8;}
    .qna-answer-overlay{
        position:fixed;inset:0;z-index:2009;
        background:rgba(15,23,42,0.48);
        display:none;
    }
    .qna-answer-modal{
        position:fixed;left:50%;top:50%;
        transform:translate(-50%,-50%);
        width:min(560px,calc(100% - 16px));
        max-height:calc(100dvh - 16px);
        display:none;flex-direction:column;
        z-index:2010;
        background:#f1f5f9;
        border:1px solid #94a3b8;
        border-radius:12px;
        box-shadow:0 1px 0 rgba(255,255,255,0.6) inset,0 24px 48px rgba(15,23,42,0.35);
        overflow:hidden;
        box-sizing:border-box;
    }
    .qna-answer-modal > .divTitle{
        width:auto;margin:0;padding:10px 14px;
        background:linear-gradient(180deg,#38bdf8 0%,#0284c7 100%);
        color:#f0f9ff;border-radius:12px 12px 0 0;
        flex:0 0 auto;
    }
    .qna-answer-body{
        display:flex;flex-direction:column;
        gap:8px;padding:10px;
        min-height:0;flex:1 1 auto;
        overflow:hidden;
        background:#fff;
        margin:8px;border:1px solid #e2e8f0;border-radius:10px;
        box-sizing:border-box;
    }
    .qna-answer-summary{
        flex:0 0 auto;
        display:flex;flex-direction:column;gap:4px;
        padding:8px 10px;
        background:#f8fafc;
        border:1px solid #e2e8f0;border-radius:8px;
    }
    .qna-answer-line{
        display:flex;align-items:flex-start;gap:8px;
        font-size:13px;line-height:1.4;color:#0f172a;
    }
    .qna-answer-line .lbl{
        flex:0 0 58px;
        color:#475569;font-weight:700;
    }
    .qna-answer-line .val{
        flex:1 1 auto;min-width:0;
        word-break:break-word;
    }
    .qna-answer-content{
        max-height:3.2em;
        overflow:hidden;
        white-space:pre-wrap;
        color:#334155;
    }
    .qna-answer-edit{
        flex:1 1 auto;min-height:0;
        display:flex;flex-direction:column;gap:4px;
    }
    .qna-answer-edit label{
        font-size:13px;font-weight:700;color:#334155;
    }
    .qna-answer-edit textarea{
        flex:1 1 auto;min-height:88px;
        width:100%;box-sizing:border-box;
        resize:none;line-height:1.45;
        padding:8px;border:1px solid #cbd5e1;border-radius:6px;
        font-size:14px;
    }
    .qna-answer-actions{
        flex:0 0 auto;
        text-align:center;padding:2px 0 0;
    }
    .qna-answer-actions button{margin:0 4px;}
    @media (max-width:768px), (orientation:landscape) and (max-height:540px){
        .qna-answer-modal{width:calc(100% - 12px);max-height:calc(100dvh - 12px);}
        .qna-answer-modal > .divTitle{font-size:16px;padding:8px 12px;}
        .qna-answer-body{margin:6px;padding:8px;gap:6px;}
        .qna-answer-summary{padding:6px 8px;}
        .qna-answer-line{font-size:13px;}
        .qna-answer-edit textarea{min-height:120px;font-size:14px;}
    }
</style>

    
    <div class="divTitle"><?= lang('Admin.title_qna_mgmt') ?></div>
    
    <div class="divList">
		<table class="default_table">
			<thead>
                <tr>
                    <th><?= lang('Admin.th_sender') ?></th>
                    <th><?= lang('Admin.th_title') ?></th>                    
					<th><?= lang('Admin.th_status') ?></th>
					<th><?= lang('Admin.th_reg_date') ?></th>
					<th><?= lang('Admin.th_reply') ?></th>
					<th><?= lang('Admin.th_delete') ?></th>                    
                </tr>
            </thead>
            <tbody id="tbodyList">
               
            
            </tbody>
        </table>

		<table width="100%" border="0" cellspacing="0" cellpadding="0">
            <tbody>
                <tr>
                    <td id="tdPageNation" align="center" height="50">
                        <a class="light-theme" id="aPagePrev" href="javascript:prevPage();"><span class="light-theme"><<</span></a>
                        <span id="spanPaginationNum">
                            <!--
                            <a class="light-theme" ><span class="current">1</span></a>
                            <a class="light-theme" ><span class="light-theme">2</span></a>
                            -->
                        </span>
                        <a class="light-theme" id="aPageNext" href="javascript:nextPage();"><span class="light-theme">>></span></a>
                    </td>
                </tr>
            </tbody>
        </table>

	</div>

    

<!-- <div class="divContent"> -->    
</div>


<div id="divAnswerQnaOverlay" class="qna-answer-overlay" onclick="closeAnswerQna();"></div>
<div id="divAnswerQna" class="qna-answer-modal">
    <div class="divTitle"><?= lang('Admin.title_qna_answer') ?></div>
    <div class="qna-answer-body">
        <input id="qnaId" type="hidden">
        <div class="qna-answer-summary">
            <div class="qna-answer-line">
                <span class="lbl"><?= lang('Admin.th_sender') ?></span>
                <span class="val" id="qnaSenderId"></span>
            </div>
            <div class="qna-answer-line">
                <span class="lbl"><?= lang('Admin.th_title') ?></span>
                <span class="val" id="qnaTitle"></span>
            </div>
            <div class="qna-answer-line">
                <span class="lbl"><?= lang('Admin.label_qna_content') ?></span>
                <span class="val qna-answer-content" id="qnaContent"></span>
            </div>
        </div>
        <div class="qna-answer-edit">
            <label for="qnaAnswer"><?= lang('Admin.label_qna_answer') ?></label>
            <textarea id="qnaAnswer"></textarea>
        </div>
        <div class="qna-answer-actions">
            <button type="button" class="btn_blue" onclick="reqAnswerQna();"><?= lang('Admin.btn_qna_answer') ?></button>
            <button type="button" class="btn_red" onclick="closeAnswerQna();"><?= lang('Admin.btn_close') ?></button>
        </div>
    </div>
</div>

<script src="/assets/js/qna_list.js?v=4"></script>