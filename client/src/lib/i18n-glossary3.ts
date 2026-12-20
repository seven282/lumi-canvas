// Bilingual glossary, part 3 (v1.6.26): sentence vocabulary —
// function words (empty English = drop), verbs, adjectives and
// single-character fallbacks so composed sentences (help,
// notices, empty states) read in English end to end instead of
// stopping at the first unknown word. Same packed format and
// rules as i18n-glossary.ts (docs/I18N.md).
export const GLOSSARY_C = `
的=|了=|把=|被=|将=will|已=already|已经=already|正在=|正=|会=will|可以=can|可=can|能=can
不能=cannot|不会=will not|不要=do not|别=do not|没=no|没有=none|无=none|不=not|不是=is not
是=is|有=has|还有=also|也=also|都=all|只=only|仅=only|就=|还=still|再=again|又=again
先=first|后=after|然后=then|之后=afterwards|之前=before|同时=at the same time|或者=or|或=or
和=and|与=and|及=and|但=but|但是=but|如果=if|若=if|则=then|因为=because|所以=so|因此=so
这=this|这个=this|这些=these|那=that|那个=that|那些=those|这里=here|那里=there|哪=which
哪个=which|什么=what|为什么=why|怎么=how|怎样=how|多少=how many|几=several|每个=each|每=each
所有=all|任何=any|任意=any|全部的=all|一=a|一个=a|一张=a|一次=once|一下=|一些=some|一点=a little
里=in|里面=inside|内=inside|外=outside|外面=outside|上边=above|下边=below|前面=front|后面=back
旁边=beside|之间=between|中间=middle|周围=around|附近=nearby|当前=current|目前=currently|现在=now
刚才=just now|刚刚=just now|马上=right away|立即=immediately|立刻=immediately|随时=any time
一直=always|总是=always|经常=often|有时=sometimes|偶尔=occasionally|从不=never|永远=forever
非常=very|很=very|更=more|最=most|比较=relatively|稍微=slightly|略=slightly|太=too|够=enough
足够=enough|至少=at least|最多=at most|大约=about|约=about|左右=or so|以上=or more|以下=or less
以内=within|以外=beyond|之外=beyond|之一=one of|其他人=others|自己=yourself|本身=itself
选择了=selected|选中=select|点选=click to select|勾选=check|取消勾选=uncheck|按下=press|松开=release
按住=hold|拖动到=drag to|拖到=drag to|放到=place on|放入=place into|移入=move into|移出=move out
移动=move|挪动=move|调整=adjust|调节=adjust|修改=change|更改=change|换成=change to|替换=replace
更换=replace|更新=update|刷新=refresh|重新=again|重置=reset|还原为=restore to|恢复到=restore to
添加了=added|新增=add|新建了=created|建立=create|生成了=generated|制作=make|做=make|做成=make into
写入=write|写=write|填写=fill in|填入=fill in|输入=enter|输出=output|读取=read|读=read|查看了=viewed
打开了=opened|关闭了=closed|关掉=close|开启=turn on|关闭功能=turn off|启用了=enabled|停用=disable
保存了=saved|存入=save to|存储为=save as|另存为=save as|导出为=export as|导入了=imported
删除了=deleted|删掉=delete|清除=clear|清掉=clear|清空了=cleared|移除掉=remove|去掉=remove
复制了=copied|拷贝=copy|克隆=clone|重复一份=duplicate|粘贴了=pasted|剪切了=cut
撤销了=undone|重做了=redone|回退=go back|前进=go forward|返回到=back to|回到=back to
跳转到=go to|定位到=locate|滚动到=scroll to|放大到=zoom to|缩小到=zoom to|适应到=fit to
对齐到=align to|吸附到=snap to|连接=connect|断开=disconnect|连到=connect to|挂载=attach|挂上=attach
卸载=detach|绑定=bind|解绑=unbind|关联=link|取消关联=unlink|引用了=referenced|参考=reference
标注了=annotated|标记了=marked|打标=tag|分类到=categorise as|归类=categorise|整理好=tidied
排序方式=sort order|按名称=by name|按时间=by time|按大小=by size|按类型=by type|升序=ascending
降序=descending|正序=ascending|倒序=descending|最新=newest|最旧=oldest|最大=largest|最小=smallest
搜索到=found|找到=found|查到=found|匹配=match|不匹配=no match|包含=contains|不包含=excludes
开始于=starts with|结束于=ends with|等于=equals|大于=greater than|小于=less than|不等于=not equal
检查了=checked|检测=detect|识别了=recognised|分析=analyse|统计了=counted|计算=calculate
估算=estimate|预计=estimated|实际=actual|平均=average|总计=total|合计=total|总数=total count
数量=count|个数=count|张数=count|次数=times|次=times|回=times|遍=times|份=copies|组=groups
类=types|种=kinds|样=styles|款=models|台=devices|部=devices|套=sets|批=batches|轮=rounds
名称=name|名字=name|命名=naming|标题栏=title bar|副标题=subtitle|脚注=footnote|页眉=header|页脚=footer
页码=page number|章节=section|小节=subsection|段落=paragraph|句子=sentence|词语=words|字符=characters
字数=character count|行数=line count|列数=column count|表格行=table row|单元格=cell|表头=table header
选项=option|选项卡=tab|单选按钮=radio button|复选=checkbox|滑杆=slider|滑块=slider|步进器=stepper
开关按钮=toggle|分段控件=segmented control|分段=segment|药丸=pill|徽标=badge|角标=badge|红点=dot
提示条=banner|横幅=banner|通知条=notice bar|吐司=toast|浮层=overlay|遮罩=scrim|背景层=backdrop
菜单项=menu item|菜单组=menu group|分隔线=separator|分割=split|拆分=split|合并=merge|组合=combine
拆开=split apart|拼合=join|拼接=stitch|裁切=crop|修剪=trim|伸缩=stretch|拉伸=stretch|压缩图片=compress image
放大图片=enlarge image|缩小图片=shrink image|旋转图片=rotate image|翻转图片=flip image
图片编辑=image editor|编辑图片=edit image|图片工具=image tools|画笔=brush|橡皮=eraser|涂抹=paint
填充色=fill colour|描边宽=stroke width|线条=line|线型=line style|虚线框=dashed box|选框=selection box
选区=selection|选取=pick|取色器=colour picker|色卡=colour card|色值=colour value|色号=colour code
红色=red|橙色=orange|黄色=yellow|绿色=green|青色=cyan|蓝色=blue|紫色=purple|粉色=pink|棕色=brown
灰色=grey|黑色=black|白色=white|金色=gold|银色=silver|靛蓝=indigo|薄荷=mint|珊瑚=coral|米色=beige
深蓝=deep blue|浅蓝=light blue|深绿=deep green|浅绿=light green|暖色=warm colours|冷色=cool colours
手机=phone|平板=tablet|桌面=desktop|电脑=computer|设备=device|屏幕=screen|窗口=window|浏览器=browser
系统=system|平台=platform|应用=app|软件=software|硬件=hardware|键盘=keyboard|鼠标=mouse|触控=touch
手势=gesture|双指=two fingers|单指=one finger|滚轮=scroll wheel|触控板=trackpad|快捷=shortcut
组合键=key combo|功能键=function key|空格键=Space|回车键=Enter|删除键=Delete key|方向键=arrow keys
用户=user|账号=account|登录=sign in|退出登录=sign out|注册=sign up|密码=password|验证码=verification code
邮箱=email|手机号=phone number|头像图=avatar image|昵称=nickname|签名=signature|简介=bio
工作区=workspace|工作台=studio|画布区=canvas area|编辑区=editor area|预览区=preview area|工具区=tool area
属性区=properties area|导航区=navigation area|内容区=content area|操作区=action area|状态栏=status bar
地址栏=address bar|搜索栏=search bar|标签栏=tab bar|工具条=toolbar|按钮组=button group|图标钮=icon button
文字钮=text button|行按钮=row button|卡片钮=card button|浮动按钮=floating button|胶囊=capsule
浮动胶囊=floating capsule|底部胶囊=bottom capsule|顶部胶囊=top capsule|侧边胶囊=side capsule
表情集=sticker pack|表情包=sticker pack|贴纸=sticker|贴图=sticker|头像框=avatar frame|挂件=charm
小鹿=deer|鹿=deer|猫=cat|狗=dog|鸟=bird|鱼=fish|兔=rabbit|熊=bear|狐=fox|狼=wolf|虎=tiger
森林=forest|草地=meadow|天空=sky|云朵=clouds|太阳=sun|月亮=moon|星星=stars|雨天=rain|雪天=snow
阳光=sunlight|夜景=night scene|室内=indoor|室外=outdoor|街道=street|城市=city|乡村=village|山=hill
海=sea|河=river|湖=lake|花=flower|树=tree|叶=leaf|草=grass|治愈=healing|可爱=cute|萌=cute
开心=happy|微笑=smile|大笑=laugh|哭=cry|生气=angry|惊讶=surprised|害羞=shy|困=sleepy|饿=hungry
挥手=wave|跳=jump|跑=run|走=walk|坐=sit|站=stand|睡=sleep|吃=eat|喝=drink|看书=read|画画=draw
唱歌=sing|跳舞=dance|玩耍=play|工作=work|学习=study|生活=life|日常=daily|节日=festival|生日=birthday
示例=example|样本=sample|演示数据=demo data|占位=placeholder|占位图=placeholder image|占位文字=placeholder text
真实=real|虚拟=virtual|模拟=simulated|测试=test|调试=debug|开发=development|生产=production|发布=release
上线=launch|下线=take offline|灰度=canary|回滚版本=roll back version|版本号=version number|构建=build
部署=deploy|打包=package|安装=install|卸载应用=uninstall|升级=upgrade|降级=downgrade|兼容=compatible
不兼容=incompatible|支持=supported|不支持=unsupported|可用性=availability|稳定性=stability|可靠性=reliability
安全性=security|隐私性=privacy|易用性=usability|可达性=accessibility|一致性检查=consistency check
图=image|点=point|线=line
`;
