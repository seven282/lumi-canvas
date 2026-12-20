// Bilingual glossary, part 1 (v1.6.26): canvas chrome, cards,
// menus and common actions. Packed "中文=English|..." pairs —
// one dictionary for the whole app (see lib/i18n.ts and
// docs/I18N.md). Longest match wins, so full-label entries here
// double as exact translations; shorter entries compose the
// rest. Add new UI copy here (or as a t() message), never as a
// second hard-coded string elsewhere.
export const GLOSSARY_A = `
语言=Language|中文=Chinese|英文=English|切换语言=Switch language|跟随系统=Follow system
无限画布工作台=Infinite Canvas Studio|打开画布中=Opening canvas|画布没打开=Canvas failed to open
重新加载=Reload|清除本地缓存并重载=Clear local cache and reload|打开得有点慢=This is taking a while
画布=Canvas|卡片=Card|卡=Card|项目=Project|全部项目=All projects|新建项目=New project
项目菜单=Project menu|当前项目=Current project|切换到项目=Switch to project|重命名项目=Rename project
删除项目=Delete project|归档项目=Archive project|取消归档项目=Unarchive project|已归档=Archived
未命名项目=Untitled project|未命名=Untitled|未命名镜头=Untitled shot|未命名图片=Untitled image
未命名卡片=Untitled card|项目名称=Project name|给项目=Rename project|改名=Rename|重命名=Rename
更多菜单=More menu|更多=More|菜单=Menu|关闭=Close|取消=Cancel|确定=OK|确认=Confirm|完成=Done
保存=Save|保存中=Saving|已保存=Saved|删除=Delete|已删除=Deleted|复制=Copy|已复制=Copied
粘贴=Paste|剪切=Cut|撤销=Undo|重做=Redo|编辑=Edit|查看=View|打开=Open|新建=New|创建=Create
添加=Add|移除=Remove|插入=Insert|选择=Select|已选=Selected|全选=Select all|取消选择=Deselect
搜索=Search|全局搜索=Global search|搜索卡片=Search cards|搜索帮助=Search help|清空搜索=Clear search
没找到相关帮助=No matching help|没找到=Not found|无结果=No results|筛选=Filter|排序=Sort
导出=Export|导入=Import|下载=Download|上传=Upload|分享=Share|打印=Print|设置=Settings
帮助=Help|使用帮助=Help|快捷键=Shortcuts|快捷键面板=Shortcuts panel|关于=About|版本=Version
版本历史=Version history|三步新手引导=3-step tour|新手引导=Tour|引导=Guide|快速上手=Quick start
只读预览=Read-only preview|退出只读预览=Exit read-only preview|只读=Read-only|预览=Preview
浅色主题=Light theme|深色主题=Dark theme|切换浅色主题=Switch to light theme
切换深色主题=Switch to dark theme|主题=Theme|深色=Dark|浅色=Light|显示工具提示=Show tooltips
工具提示=Tooltips|开=On|关=Off|已开启=On|已关闭=Off|启用=Enable|禁用=Disable|已禁用=Disabled
智能整理=Smart tidy|整理=Tidy|按类型分列=Columns by type|按类型横排=Rows by type|网格排版=Grid layout
镜头一键编号=Number shots|编号规则=Numbering rule|全部镜头批量出图=Generate all shots
检测重复图片=Find duplicate images|重复图片=Duplicate images|回收站=Trash|打开回收站=Open trash
操作记录=Activity log|打开操作记录=Open activity log|自动备份=Auto backup|自动备份设置=Auto backup settings
运行状态=Status|打开运行状态=Open status|待同步=Pending sync|已同步=Synced|同步中=Syncing
离线=Offline|在线=Online|画布偏重=Canvas is heavy|张卡=cards|项=items|个=items|条=items
适应全部卡片=Fit all cards|适应全部=Fit all|适应=Fit|缩放=Zoom|放大=Zoom in|缩小=Zoom out
比例=Zoom level|平移=Pan|拖动=Drag|拖拽=Drag|滚动=Scroll|双击=Double-click|单击=Click|点击=Click
右键=Right-click|长按=Long-press|框选=Marquee select|多选=Multi-select|单选=Single select
对齐=Align|左对齐=Align left|右对齐=Align right|居中=Center|水平居中=Center horizontally
垂直居中=Center vertically|顶对齐=Align top|底对齐=Align bottom|分布=Distribute|等距分布=Distribute evenly
间距=Gap|吸附=Snap|参考线=Guide|锁定参考线=Lock guides|分组=Group|取消分组=Ungroup|编组=Group
图层=Layer|图层面板=Layers panel|上移一层=Bring forward|下移一层=Send backward|置于顶层=Bring to front
置于底层=Send to back|锁定=Lock|解锁=Unlock|已锁定=Locked|隐藏=Hide|显示=Show|可见=Visible
书签=Bookmark|书签视角=Bookmarked views|视角=View|跳到视角=Go to view|小地图=Minimap|导航=Navigate
看板=Board|日历=Calendar|甘特图=Gantt|时间线=Timeline|演示=Present|全屏=Full screen|退出全屏=Exit full screen
人物=Character|角色=Character|新建人物卡=New character card|人物卡=Character card|镜头=Shot|镜头卡=Shot card
图片=Image|图片卡=Image card|提示词=Prompt|提示词卡=Prompt card|文字=Text|文字卡=Text card
备注=Note|便签=Note|主体=Subject|主体卡=Subject card|画框=Frame|形状=Shape|图形=Shape
音频=Audio|音频卡=Audio card|批注=Comment|评论=Comment|参考图=Reference image|界面=Interface
画板=Artboard|设计=Design|动画=Animation|图片动画=Image animation|表情=Expression|头像=Avatar
场景=Scene|背景=Background|前景=Foreground|内容=Content|标题=Title|说明=Description|备注说明=Notes
状态=Status|标签=Tag|分类=Category|素材分类=Asset category|素材=Asset|资产=Assets|资产库=Asset library
收藏=Favourite|已收藏=Favourited|取消收藏=Unfavourite|常用=Common|最近=Recent|全部=All|其他=Other
默认=Default|自定义=Custom|随机=Random|推荐=Recommended|通用=General|我的=My|首页=Home
发现=Discover|消息=Messages|搜索框=Search box|输入框=Input|按钮=Button|主按钮=Primary button
开关=Switch|复选框=Checkbox|下拉框=Dropdown|标签页=Tabs|表格=Table|图表=Chart|容器=Container
图标=Icon|分割线=Divider|徽章=Badge|大标题=Heading|正文=Body|列表=List|卡片列表=Card list
首帧=First frame|尾帧=Last frame|首尾帧=First/last frames|景别=Shot size|特写=Close-up|近景=Medium close-up
中景=Medium shot|远景=Long shot|全景=Wide shot|运镜=Camera move|光线=Lighting|台词=Dialogue
配音=Voiceover|配乐=Music|音效=Sound effects|字幕=Subtitles|时长=Duration|循环=Loop|单次=Once
往返=Ping-pong|淡入淡出=Crossfade|硬切=Hard cut|转场=Transition|节拍=Beats|动作=Action|外貌=Appearance
风格=Style|正面=Front|侧面=Side|背面=Back|俯视=Top view|仰视=Low angle|运动方向=Motion direction
左=Left|右=Right|上=Up|下=Down|中=Medium|大=Large|小=Small|高=High|低=Low|宽=Wide|窄=Narrow
横版=Landscape|竖版=Portrait|方形=Square|圆形=Circle|矩形=Rectangle|圆角=Rounded corners|描边=Stroke
描边颜色=Stroke colour|无描边=No stroke|填充=Fill|无填充=No fill|无背景=No background|文字颜色=Text colour
自定义文字颜色=Custom text colour|颜色=Colour|字号=Font size|加粗=Bold|斜体=Italic|下划线=Underline
字体=Font|行高=Line height|字距=Letter spacing|透明度=Opacity|不透明度=Opacity|阴影=Shadow|模糊=Blur
旋转=Rotate|翻转=Flip|水平翻转=Flip horizontally|垂直翻转=Flip vertically|裁剪=Crop|抠图=Cutout
去背景=Remove background|透明背景=Transparent background|水印=Watermark|压缩=Compress|批量压缩=Batch compress
批量导入=Batch import|批量=Batch|批量编辑=Batch edit|批量生成=Batch generate|批量导出=Batch export
生成=Generate|生成中=Generating|生成图=Generated image|生成队列=Generation queue|生成历史=Generation history
出图=Generate image|重新生成=Regenerate|生成失败=Generation failed|生成成功=Generated|队列=Queue
负面提示词=Negative prompt|正面提示词=Positive prompt|提示词工程=Prompt engineering|模板=Template
卡片模板=Card templates|对话模板=Chat templates|模板库=Template library|一句话 AI 建项目=Build a project with AI
与 AI 对话=Chat with AI|和 Muse 说点什么=Ask Muse anything|发送=Send|停止=Stop|重试=Retry|重新读取=Reload
重新尝试=Try again|失败=Failed|成功=Success|错误=Error|警告=Warning|提示=Tip|注意=Note|信息=Info
通过=Passed|需修复=Needs fixing|未检=Not checked|待处理=Pending|已解决=Resolved|未定=TBD|有图=Has image
无图=No image|定位=Locate|跳转=Go to|返回=Back|下一步=Next|上一步=Previous|继续=Continue|跳过=Skip
开始=Start|结束=End|暂停=Pause|播放=Play|停止播放=Stop|录制=Record|时长上限=Max duration
今天=Today|昨天=Yesterday|明天=Tomorrow|本周=This week|本月=This month|逾期=Overdue|到期=Due
截止日期=Due date|设日期=Set date|日期=Date|时间=Time|分钟=minutes|秒=seconds|小时=hours|天=days
重要=Important|紧急=Urgent|普通=Normal|优先级=Priority|负责人=Owner|进度=Progress|完成度=Completion
任务=Task|任务列表=Task list|清单=Checklist|检查=Check|质检=QC|质检结论=QC result|走查=Review
数据=Data|数据与安全=Data and safety|备份=Backup|恢复=Restore|快照=Snapshot|自动快照=Auto snapshot
手动快照=Manual snapshot|恢复前备份=Pre-restore backup|清空=Clear|清空回收站=Empty trash|永久删除=Delete permanently
活动=Activity|日志=Log|记录=Record|历史=History|最近使用=Recently used|使用次数=Uses|统计=Statistics
性能=Performance|性能剖析=Performance profile|流畅模式=Smooth mode|帧率=Frame rate|卡顿=Jank
存储=Storage|容量=Capacity|占用=Used|清理=Clean up|重复=Duplicates|孤儿=Orphaned|健康=Health
安全=Security|权限=Permissions|只读模式=Read-only mode|协作=Collaboration|评论区=Comments
`;
