// fx-lines.js: the effect sentences, English | Japanese | Indonesian, one per line. Read by fx-lang.js; loaded only when the site
// is not in English. The English column is a pattern: %n number, %x 3.5x, %p 20%, %s stats, %e elements, %a ailments, %r races,
// %w equipment, %t target, %k names. $1… are those pieces in the English order; {…} is left out when its piece is missing.
// The target, the duration, the condition and the notes are not written here: BACK takes them off first.
export const BASE = String.raw`
Increase %s by %p|$1を$2アップ|Meningkatkan $1 sebanyak $2
Increase %s by %n|$1を$2アップ|Meningkatkan $1 sebanyak $2
Increase %s \(%p\)|$1アップ（$2）|Meningkatkan $1 ($2)
Increase %s \(%p\) and %s \(%p\)|$1アップ（$2）、$3アップ（$4）|Meningkatkan $1 ($2) dan $3 ($4)
Increase %s|$1アップ|Meningkatkan $1
Increase %s by %n and %s by %n|$1を$2、$3を$4アップ|Meningkatkan $1 sebanyak $2, serta $3 sebanyak $4
Increase %s by %p and %s by %p|$1を$2、$3を$4アップ|Meningkatkan $1 sebanyak $2, serta $3 sebanyak $4
Increase %s by %p, %s by %p and %s by %p|$1を$2、$3を$4、$5を$6アップ|Meningkatkan $1 sebanyak $2, $3 sebanyak $4, dan $5 sebanyak $6
Increase %s by %p, %s by %p, %s by %p and %s by %p|$1を$2、$3を$4、$5を$6、$7を$8アップ|Meningkatkan $1 sebanyak $2, $3 sebanyak $4, $5 sebanyak $6, dan $7 sebanyak $8
Reduce %s by %p|$1を$2ダウン|Mengurangi $1 sebanyak $2
Reduce %s by %p and %s by %p|$1を$2、$3を$4ダウン|Mengurangi $1 sebanyak $2, serta $3 sebanyak $4
Reduce %s by %p, %s by %p and %s by %p|$1を$2、$3を$4、$5を$6ダウン|Mengurangi $1 sebanyak $2, $3 sebanyak $4, dan $5 sebanyak $6
Increase static %s \(%n\)|$1の基本値アップ（$2）|Meningkatkan nilai dasar $1 ($2)
Increase equipment %s by %p|武具$1を$2アップ|Meningkatkan $1 perlengkapan sebanyak $2
Increase equipment %s \(%p\)|武具$1アップ（$2）|Meningkatkan $1 perlengkapan ($2)
Increase equipment %s \(%p\) and physical accuracy \(%p\)|武具$1アップ（$2）、物理命中率アップ（$3）|Meningkatkan $1 perlengkapan ($2) dan akurasi fisik ($3)
Increase %s by an additional %p \(max %p\)|$1をさらに$2アップ（最大$3）|Meningkatkan $1 sebanyak $2 lagi (maksimal $3)
Increase %s damage by %p|$1ダメージを$2アップ|Meningkatkan damage $1 sebanyak $2
Increase %s damage \(%p\)|$1ダメージアップ（$2）|Meningkatkan damage $1 ($2)
Increase %s damage|$1ダメージアップ|Meningkatkan damage $1
Increase resistance to %e by %p|$1耐性を$2アップ|Meningkatkan resistansi $1 sebanyak $2
Increase resistance to %e by %p and (?:resistance to )?%e by %p|$1耐性を$2、$3耐性を$4アップ|Meningkatkan resistansi $1 sebanyak $2 dan resistansi $3 sebanyak $4
Reduce resistance to %e by %p|$1耐性を$2ダウン|Mengurangi resistansi $1 sebanyak $2
Reduce resistance to %e by %p and (?:resistance to )?%e by %p|$1耐性を$2、$3耐性を$4ダウン|Mengurangi resistansi $1 sebanyak $2 dan resistansi $3 sebanyak $4
Increase resistance to all elements by %p|全属性耐性を$1アップ|Meningkatkan resistansi semua elemen sebanyak $1
Reduce resistance to all elements by %p|全属性耐性を$1ダウン|Mengurangi resistansi semua elemen sebanyak $1
Increase %e resistance|$1耐性アップ|Meningkatkan resistansi $1
Increase %e resistance by %p|$1耐性を$2アップ|Meningkatkan resistansi $1 sebanyak $2
Increase resistance to %a by %p|$1耐性を$2アップ|Meningkatkan resistansi terhadap $1 sebanyak $2
Increase %a resistance by %p|$1耐性を$2アップ|Meningkatkan resistansi terhadap $1 sebanyak $2
Increase resistance to all status effects by %p|全状態異常耐性を$1アップ|Meningkatkan resistansi terhadap semua status abnormal sebanyak $1
Reduce resistance to %a by %p|$1耐性を$2ダウン|Mengurangi resistansi terhadap $1 sebanyak $2
Increase break resistance to %s by %p|$1ダウン耐性を$2アップ|Meningkatkan resistansi terhadap penurunan $1 sebanyak $2
Inflict %a \(\+%p %s\)|$1を付与（$3+$2）|Memberikan status $1 (+$2 $3)
Inflict %a|$1を付与|Memberikan status $1
Inflict all status effects|全状態異常を付与|Memberikan semua status abnormal
Inflict one random status effect|ランダムな状態異常を1種付与|Memberikan 1 status abnormal acak
Inflict %n random status effects|ランダムな状態異常を$1種付与|Memberikan $1 status abnormal acak
Cure %a|$1を回復|Menyembuhkan status $1
Cure all status effects after battle|バトル後に全状態異常を回復|Menyembuhkan semua status abnormal setelah battle
Cure all status effects|全状態異常を回復|Menyembuhkan semua status abnormal
Remove %a|$1を解除|Menghapus status $1
Physical(\*)? damage \(%x, %s\)|物理{*$1}ダメージ（$2、$3）|Damage fisik{*$1} ($2, $3)
Physical(\*)? %e damage \(%x, %s\)|$2物理{*$1}ダメージ（$3、$4）|Damage fisik{*$1} $2 ($3, $4)
Magic(\*)? damage \(%x, %s\)|魔法{*$1}ダメージ（$2、$3）|Damage magic{*$1} ($2, $3)
Magic(\*)? %e damage \(%x, %s\)|$2魔法{*$1}ダメージ（$3、$4）|Damage magic{*$1} $2 ($3, $4)
Hybrid(\*)? damage \(%x, %s\)|ハイブリッド{*$1}ダメージ（$2、$3）|Damage hibrida{*$1} ($2, $3)
Hybrid(\*)? %e damage \(%x, %s\)|$2ハイブリッド{*$1}ダメージ（$3、$4）|Damage hibrida{*$1} $2 ($3, $4)
Physical(\*)? damage \(%x \* %n = %x, %s\)|物理{*$1}ダメージ（$2×$3＝$4、$5）|Damage fisik{*$1} ($2 × $3 = $4, $5)
Physical(\*)? %e damage \(%x \* %n = %x, %s\)|$2物理{*$1}ダメージ（$3×$4＝$5、$6）|Damage fisik{*$1} $2 ($3 × $4 = $5, $6)
Magic(\*)? damage \(%x \* %n = %x, %s\)|魔法{*$1}ダメージ（$2×$3＝$4、$5）|Damage magic{*$1} ($2 × $3 = $4, $5)
Magic(\*)? %e damage \(%x \* %n = %x, %s\)|$2魔法{*$1}ダメージ（$3×$4＝$5、$6）|Damage magic{*$1} $2 ($3 × $4 = $5, $6)
Hybrid(\*)? damage \(%x \* %n = %x, %s\)|ハイブリッド{*$1}ダメージ（$2×$3＝$4、$5）|Damage hibrida{*$1} ($2 × $3 = $4, $5)
Hybrid(\*)? %e damage \(%x \* %n = %x, %s\)|$2ハイブリッド{*$1}ダメージ（$3×$4＝$5、$6）|Damage hibrida{*$1} $2 ($3 × $4 = $5, $6)
Magic(\*)? %e damage \(EvoMAG \* \(%x %s \+ %x %s\)\)|$2魔法{*$1}ダメージ（召喚魔力×（$4 $3＋$6 $5））|Damage magic{*$1} $2 (EVO MAG × ($3 $4 + $5 $6))
Magic(\*)? damage \(EvoMAG \* \(%x %s \+ %x %s\)\)|魔法{*$1}ダメージ（召喚魔力×（$3 $2＋$5 $4））|Damage magic{*$1} (EVO MAG × ($2 $3 + $4 $5))
Physical(\*)? damage \(%x %s at %p morale to %x %s at %p morale\)|物理{*$1}ダメージ（士気$4で$3 $2〜士気$7で$6 $5）|Damage fisik{*$1} ($2 $3 pada moral $4 hingga $5 $6 pada moral $7)
Physical(\*)? %e damage \(%x %s at %p morale to %x %s at %p morale\)|$2物理{*$1}ダメージ（士気$5で$4 $3〜士気$8で$7 $6）|Damage fisik{*$1} $2 ($3 $4 pada moral $5 hingga $6 $7 pada moral $8)
Magic(\*)? damage \(%x %s at %p morale to %x %s at %p morale\)|魔法{*$1}ダメージ（士気$4で$3 $2〜士気$7で$6 $5）|Damage magic{*$1} ($2 $3 pada moral $4 hingga $5 $6 pada moral $7)
Magic(\*)? %e damage \(%x %s at %p morale to %x %s at %p morale\)|$2魔法{*$1}ダメージ（士気$5で$4 $3〜士気$8で$7 $6）|Damage magic{*$1} $2 ($3 $4 pada moral $5 hingga $6 $7 pada moral $8)
Physical(\*)? damage \(%x, %s\) with consecutive damage increase \(max\. %n times, \+%x %s each, %x total\)|連続使用で威力が上がる物理{*$1}ダメージ（$2、$3。1回ごとに$6+$5、最大$4回、合計$7）|Damage fisik{*$1} yang meningkat jika digunakan berturut-turut ($2, $3; +$5 $6 setiap kali, maksimal $4 kali, total $7)
Physical(\*)? %e damage \(%x, %s\) with consecutive damage increase \(max\. %n times, \+%x %s each, %x total\)|連続使用で威力が上がる$2物理{*$1}ダメージ（$3、$4。1回ごとに$7+$6、最大$5回、合計$8）|Damage fisik{*$1} $2 yang meningkat jika digunakan berturut-turut ($3, $4; +$6 $7 setiap kali, maksimal $5 kali, total $8)
Magic(\*)? damage \(%x, %s\) with consecutive damage increase \(max\. %n times, \+%x %s each, %x total\)|連続使用で威力が上がる魔法{*$1}ダメージ（$2、$3。1回ごとに$6+$5、最大$4回、合計$7）|Damage magic{*$1} yang meningkat jika digunakan berturut-turut ($2, $3; +$5 $6 setiap kali, maksimal $4 kali, total $7)
Magic(\*)? %e damage \(%x, %s\) with consecutive damage increase \(max\. %n times, \+%x %s each, %x total\)|連続使用で威力が上がる$2魔法{*$1}ダメージ（$3、$4。1回ごとに$7+$6、最大$5回、合計$8）|Damage magic{*$1} $2 yang meningkat jika digunakan berturut-turut ($3, $4; +$6 $7 setiap kali, maksimal $5 kali, total $8)
Physical damage \(%x, %s\) as %s drain|物理ダメージ（$1、$2）、$3吸収|Damage fisik ($1, $2) yang menyerap $3
Physical %e damage \(%x, %s\) as %s drain|$1物理ダメージ（$2、$3）、$4吸収|Damage fisik $1 ($2, $3) yang menyerap $4
Magic damage \(%x, %s\) as %s drain|魔法ダメージ（$1、$2）、$3吸収|Damage magic ($1, $2) yang menyerap $3
Magic %e damage \(%x, %s\) as %s drain|$1魔法ダメージ（$2、$3）、$4吸収|Damage magic $1 ($2, $3) yang menyerap $4
Hybrid damage \(%x, %s\) as %s drain|ハイブリッドダメージ（$1、$2）、$3吸収|Damage hibrida ($1, $2) yang menyerap $3
Physical %e damage \(%x, %x to %r monsters, %s\)|$1物理ダメージ（$2、$4には$3、$5）|Damage fisik $1 ($2, $3 terhadap jenis $4, $5)
Magic %e damage \(%x, %x to %r monsters, %s\)|$1魔法ダメージ（$2、$4には$3、$5）|Damage magic $1 ($2, $3 terhadap jenis $4, $5)
Hybrid damage \(%x %s at %p morale to %x %s at %p morale\)|ハイブリッドダメージ（士気$3で$2 $1〜士気$6で$5 $4）|Damage hibrida ($1 $2 pada moral $3 hingga $4 $5 pada moral $6)
Cast Death \(%p\) or deal magic damage \(%x \* %n = %x, %s\)|デス（$1）、または魔法ダメージ（$2×$3＝$4、$5）|Menggunakan Death ($1) atau memberikan damage magic ($2 × $3 = $4, $5)
Increase magic damage dealt to broken enemies by %p|ブレイク中の敵への魔法ダメージを$1アップ|Meningkatkan damage magic terhadap musuh yang terkena BREAK sebanyak $1
Absorb all elemental damage|全属性ダメージを吸収|Menyerap semua damage elemen
Increase physical evasion \(%p\)|物理回避アップ（$1）|Meningkatkan peluang menghindari serangan fisik ($1)
Physical damage \(%x, %x to %r monsters, %s\)|物理ダメージ（$1、$3には$2、$4）|Damage fisik ($1, $2 terhadap jenis $3, $4)
Magic damage \(%x, %x to %r monsters, %s\)|魔法ダメージ（$1、$3には$2、$4）|Damage magic ($1, $2 terhadap jenis $3, $4)
Sacrifice %p %s to deal physical damage \(%x, %s\)|$2を$1消費して物理ダメージ（$3、$4）|Mengorbankan $1 $2 untuk memberikan damage fisik ($3, $4)
Sacrifice %p %s to deal physical %e damage \(%x, %s\)|$2を$1消費して$3物理ダメージ（$4、$5）|Mengorbankan $1 $2 untuk memberikan damage fisik $3 ($4, $5)
Sacrifice %p %s to deal magic damage \(%x, %s\)|$2を$1消費して魔法ダメージ（$3、$4）|Mengorbankan $1 $2 untuk memberikan damage magic ($3, $4)
Sacrifice %p %s to deal magic %e damage \(%x, %s\)|$2を$1消費して$3魔法ダメージ（$4、$5）|Mengorbankan $1 $2 untuk memberikan damage magic $3 ($4, $5)
Sacrifice %t to restore %p %s and %p %s|$1を犠牲にして$3を$2、$5を$4回復|Mengorbankan $1 untuk memulihkan $2 $3 dan $4 $5
Consume all %s to deal magic(\*)? %e damage \(%x, %s\) with \(%x, consumed %s\) bonus damage|$1をすべて消費して$3魔法{*$2}ダメージ（$4、$5）、消費した$7による追加ダメージ（$6）|Menghabiskan semua $1 untuk memberikan damage magic{*$2} $3 ($4, $5) dengan bonus damage ($6, $7 yang dihabiskan)
Consume all %s to deal magic(\*)? damage \(%x, %s\) with \(%x, consumed %s\) bonus damage|$1をすべて消費して魔法{*$2}ダメージ（$3、$4）、消費した$6による追加ダメージ（$5）|Menghabiskan semua $1 untuk memberikan damage magic{*$2} ($3, $4) dengan bonus damage ($5, $6 yang dihabiskan)
%n physical attacks \(%x each, %x total, %s\)|物理攻撃$1回（1回$2、合計$3、$4）|$1 serangan fisik (masing-masing $2, total $3, $4)
%n physical attacks \(%x each, %x avg, %s\)|物理攻撃$1回（1回$2、平均$3、$4）|$1 serangan fisik (masing-masing $2, rata-rata $3, $4)
Fixed(\*)? damage \(%n\)|固定{*$1}ダメージ（$2）|Damage tetap{*$1} ($2)
Fixed(\*)? %e damage \(%n\)|$2固定{*$1}ダメージ（$3）|Damage tetap{*$1} $2 ($3)
%p %s damage|$2の$1分のダメージ|Damage sebesar $1 $2
Increase %e physical damage by %p and %e physical damage by %p|$1物理ダメージを$2、$3物理ダメージを$4アップ|Meningkatkan damage fisik $1 sebanyak $2, serta $3 sebanyak $4
Increase %e magic damage by %p and %e magic damage by %p|$1魔法ダメージを$2、$3魔法ダメージを$4アップ|Meningkatkan damage magic $1 sebanyak $2, serta $3 sebanyak $4
Increase %e physical damage by %p|$1物理ダメージを$2アップ|Meningkatkan damage fisik $1 sebanyak $2
Increase %e magic damage by %p|$1魔法ダメージを$2アップ|Meningkatkan damage magic $1 sebanyak $2
Increase %e physical damage|$1物理ダメージアップ|Meningkatkan damage fisik $1
Increase %e magic damage|$1魔法ダメージアップ|Meningkatkan damage magic $1
Increase all physical elemental(?: damage)? physical damage by %p|全属性の物理ダメージを$1アップ|Meningkatkan damage fisik semua elemen sebanyak $1
Increase all magic elemental(?: damage)? magic damage by %p|全属性の魔法ダメージを$1アップ|Meningkatkan damage magic semua elemen sebanyak $1
Increase physical and magic damage against all races by %p|全種族への物理・魔法ダメージを$1アップ|Meningkatkan damage fisik dan magic terhadap semua jenis sebanyak $1
Increase physical damage against all races by %p|全種族への物理ダメージを$1アップ|Meningkatkan damage fisik terhadap semua jenis sebanyak $1
Increase magic damage against all races by %p|全種族への魔法ダメージを$1アップ|Meningkatkan damage magic terhadap semua jenis sebanyak $1
Increase physical and magic damage against %r by %p|$1への物理・魔法ダメージを$2アップ|Meningkatkan damage fisik dan magic terhadap jenis $1 sebanyak $2
Increase physical damage against %r by %p|$1への物理ダメージを$2アップ|Meningkatkan damage fisik terhadap jenis $1 sebanyak $2
Increase magic damage against %r by %p|$1への魔法ダメージを$2アップ|Meningkatkan damage magic terhadap jenis $1 sebanyak $2
Reduce physical damage from %r \(%p\) done|$1から受ける物理ダメージを軽減（$2）|Mengurangi damage fisik dari jenis $1 ($2)
Reduce magic damage from %r \(%p\) done|$1から受ける魔法ダメージを軽減（$2）|Mengurangi damage magic dari jenis $1 ($2)
Increase damage dealt by jump attacks by %p|ジャンプ系アビリティのダメージを$1アップ|Meningkatkan damage ability Jump sebanyak $1
Increase damage received from %w by %p|$1で受けるダメージを$2アップ|Meningkatkan damage yang diterima dari $1 sebanyak $2
Usable from turn %n,? %n-turn cooldown|$1ターン目から使用可能、再使用まで$2ターン|Dapat digunakan mulai giliran ke-$1, cooldown $2 giliran
\[%n turns? cooldown, available on turn %n\]|［$2ターン目から使用可能、再使用まで$1ターン］|[Dapat digunakan mulai giliran ke-$2, cooldown $1 giliran]
\[%n uses? per battle\]|［1バトルに$1回］|[$1 kali per battle]
Increase %s gauge by %n|$1ゲージを$2増加|Mengisi bar $1 sebanyak $2
Increase %s gauge by %n per turn|毎ターン$1ゲージを$2増加|Mengisi bar $1 sebanyak $2 setiap giliran
Reduce %s gauge by %n|$1ゲージを$2減少|Mengurangi bar $1 sebanyak $2
Increase the limit burst gauge fill rate by %p|LBゲージの上昇量を$1アップ|Meningkatkan kecepatan pengisian bar LB sebanyak $1
Transfer %s gauge to another unit|$1ゲージを他のユニットに渡す|Memindahkan bar $1 ke unit lain
Fill esper gauge by %n|召喚ゲージを$1増加|Mengisi bar esper sebanyak $1
Add %e element \(%p\) to physical attacks|物理攻撃に$1を付与（$2）|Memberikan elemen $1 ($2) pada serangan fisik
Remove every element added to physical attacks|物理攻撃に付与された属性をすべて解除|Menghapus semua elemen yang ditambahkan ke serangan fisik
Remove the %e elements? added to physical attacks|物理攻撃に付与された$1を解除|Menghapus elemen $1 yang ditambahkan ke serangan fisik
Recover %s \(%p\) per turn|毎ターン$1を回復（$2）|Memulihkan $1 ($2) setiap giliran
Restore %n %s|$2を$1回復|Memulihkan $1 $2
Restore %n %s and %n %s|$2を$1、$4を$3回復|Memulihkan $1 $2 dan $3 $4
Restore %p %s|$2を$1回復|Memulihkan $1 $2
Restore %p %s and %p %s|$2を$1、$4を$3回復|Memulihkan $1 $2 dan $3 $4
Restore %n \(\+%x, Heal\) %s|$3を$1回復（+$2、回復力）|Memulihkan $1 $3 (+$2, Heal)
Restore %n \(\+%x, Heal\) %s per turn|毎ターン$3を$1回復（+$2、回復力）|Memulihkan $1 $3 (+$2, Heal) setiap giliran
Restore %n %s per turn|毎ターン$2を$1回復|Memulihkan $1 $2 setiap giliran
Restore %n %s split over %n turns|$3ターンかけて$2を合計$1回復|Memulihkan total $1 $2 selama $3 giliran
Restore %n \(\+%x, Heal\) %s split over %n turns|$4ターンかけて$3を合計$1回復（+$2、回復力）|Memulihkan total $1 $3 (+$2, Heal) selama $4 giliran
Regenerate %n %s per turn|毎ターン$2を$1回復|Memulihkan $1 $2 setiap giliran
Increase physical accuracy by %p|物理命中率を$1アップ|Meningkatkan akurasi fisik sebanyak $1
Increase crit\. chance by %p|クリティカル率を$1アップ|Meningkatkan peluang critical sebanyak $1
Reduce damage taken by %p|受けるダメージを$1軽減|Mengurangi damage yang diterima sebanyak $1
Reduce damage taken from physical attacks(?: taken)? by %p|受ける物理ダメージを$1軽減|Mengurangi damage fisik yang diterima sebanyak $1
Reduce damage taken by magic attacks by %p|受ける魔法ダメージを$1軽減|Mengurangi damage magic yang diterima sebanyak $1
%p chance of evading physical attacks|物理攻撃を$1の確率で回避|Peluang $1 untuk menghindari serangan fisik
%p chance of evading magic attacks|魔法攻撃を$1の確率で回避|Peluang $1 untuk menghindari serangan magic
Dodge %n physical attacks?|物理攻撃を$1回回避|Menghindari $1 serangan fisik
Increase maximum chain modifier by %p|チェイン上限を$1アップ|Meningkatkan batas chain sebanyak $1
Increase chain modifier cap \(%p\) when dual wielding; ignores parameter limit|二刀流時：チェイン上限アップ（$1、能力上限を無視）|Meningkatkan batas chain ($1) ketika 2 senjata digunakan (mengabaikan batas parameter)
Increase the speed at which non-elemental chains stack by %p|無属性チェインの上昇量を$1アップ|Meningkatkan kecepatan naiknya chain tanpa elemen sebanyak $1
Increase the speed at which %e chains stack by %p|$1チェインの上昇量を$2アップ|Meningkatkan kecepatan naiknya chain elemen $1 sebanyak $2
Increase the speed at which elemental chains stack by %p|属性チェインの上昇量を$1アップ|Meningkatkan kecepatan naiknya chain elemen sebanyak $1
Allow this skill to chain by itself|このスキルだけでチェインが可能|Skill ini dapat membentuk chain sendiri
Increase chance of being targeted by %p|狙われる確率を$1アップ|Meningkatkan peluang menjadi target musuh sebanyak $1
Reduce chance of being targeted by %p|狙われる確率を$1ダウン|Mengurangi peluang menjadi target musuh sebanyak $1
Increase %s modifier by %x|$1倍率を$2加算|Meningkatkan pengali $1 sebanyak $2
Increase ability modifier by %x|アビリティ倍率を$1加算|Meningkatkan pengali ability sebanyak $1
Increase ability modifier of %k by %x|$1の倍率を$2加算|Meningkatkan pengali $1 sebanyak $2
Increase ability modifier of %k by %x \(%x per %p above %p\)|$1の倍率を$2加算（$5を超えた$4ごとに$3）|Meningkatkan pengali $1 sebanyak $2 ($3 untuk setiap $4 di atas $5)
Increase ability modifier of morale-based damage by %x \(%x per %p above %p\)|士気で変わるダメージのアビリティ倍率を$1加算（$4を超えた$3ごとに$2）|Meningkatkan pengali ability untuk damage berbasis moral sebanyak $1 ($2 untuk setiap $3 di atas $4)
Increase %s modifier of morale-based damage by %x \(%x per %p above %p\)|士気で変わるダメージの$1倍率を$2加算（$5を超えた$4ごとに$3）|Meningkatkan pengali $1 untuk damage berbasis moral sebanyak $2 ($3 untuk setiap $4 di atas $5)
Increase %s modifier of evoke damage \(%s\) by %x|召喚ダメージ（$2）の$1倍率を$3加算|Meningkatkan pengali $1 untuk damage pemanggilan esper ($2) sebanyak $3
Increase damage of %k by \(%x\)|$1のダメージ倍率を$2加算|Meningkatkan pengali damage $1 sebanyak $2
Increase physical damage of skills by \(%x\)|スキルの物理ダメージ倍率を$1加算|Meningkatkan pengali damage fisik skill sebanyak $1
Increase magic damage of skills by \(%x\)|スキルの魔法ダメージ倍率を$1加算|Meningkatkan pengali damage magic skill sebanyak $1
Increase power of the next normal attack \(\+%x, max \+%x\)|次の通常攻撃の威力アップ（+$1、最大+$2）|Meningkatkan kekuatan serangan normal berikutnya (+$1, maksimal +$2)
Increase power of the next normal attack \(\+%x, max \+%x\) and increase damage taken by %p|次の通常攻撃の威力アップ（+$1、最大+$2）、受けるダメージを$3アップ|Meningkatkan kekuatan serangan normal berikutnya (+$1, maksimal +$2) dan damage yang diterima sebanyak $3
\[Requirement: Set as party leader\]|［条件：パーティリーダーに設定］|[Syarat: dijadikan leader party]
Increase morale by %n for this team|味方チームの士気を$1アップ|Meningkatkan moral tim sendiri sebanyak $1
Reduce morale by %n for this team|味方チームの士気を$1ダウン|Mengurangi moral tim sendiri sebanyak $1
No effect|効果なし|Tidak ada efek
Grant a %n %s shield|$2バリア（$1）を付与|Memberikan barier $2 sebesar $1
Grant %c-cast %m|$2を1ターンに$1回使用可能|Dapat menggunakan $2 $1 kali dalam satu giliran
Grant '%s \+%p' passive|パッシブ「$1+$2」を付与|Memberikan pasif "$1 +$2"
Grant '%s Damage \+%p' passive|パッシブ「$1ダメージ+$2」を付与|Memberikan pasif "Damage $1 +$2"
Grant '%e Resistance \+%p' passive|パッシブ「$1耐性+$2」を付与|Memberikan pasif "Resistansi $1 +$2"
Grant %k|「$1」を付与|Memberikan $1
Grant '%k' passive|パッシブ「$1」を付与|Memberikan pasif "$1"
Enable unit to equip two one-handed weapons|片手用武器を2つ装備可能|Memungkinkan penggunaan 2 senjata satu tangan
%p chance to set %s to %n upon fatal damage, if %s was above %p|$4が$5を超えている時に致死ダメージを受けると、$1の確率で$2 $3で耐える|Peluang $1 untuk bertahan dengan $3 $2 ketika menerima damage fatal, jika $4 di atas $5
%p chance to set %s to %p upon fatal damage, if %s was above %p|$4が$5を超えている時に致死ダメージを受けると、$1の確率で$2 $3で耐える|Peluang $1 untuk bertahan dengan $3 $2 ketika menerima damage fatal, jika $4 di atas $5
Auto-revive \(%p %s\)|リレイズ（$2 $1）|Hidup kembali otomatis ($1 $2)
Revive %t from KO \(%p %s\)|$1：戦闘不能を回復（$3 $2）|Menghidupkan kembali $1 dari K.O. ($2 $3)
Instant KO|即死|K.O. seketika
Instant KO to %r target|$1の対象を即死させる|K.O. seketika pada target jenis $1
Increase (?:Esper summon|all summoning) damage by %p|召喚ダメージを$1アップ|Meningkatkan damage pemanggilan esper sebanyak $1
Increase all stats gained from espers by %p|幻獣から得る全能力を$1アップ|Meningkatkan semua status dari esper sebanyak $1
Allow unit to summon any esper in party|パーティ内のどの幻獣でも召喚可能|Unit dapat memanggil esper mana pun di party
Remove all buffs and debuffs|すべての強化と弱体を解除|Menghapus semua buff dan debuff
Remove all buffs|すべての強化を解除|Menghapus semua buff
Remove all debuffs|すべての弱体を解除|Menghapus semua debuff
Remove %s debuffs?|$1ダウンを解除|Menghapus debuff $1
Remove %a debuffs?|$1ダウンを解除|Menghapus debuff $1
Remove %s(?:,| and) %a debuffs?|$1ダウンと$2を解除|Menghapus debuff $1 dan $2
Remove reductions to %s|$1ダウンを解除|Menghapus penurunan $1
Remove buffs to %s|$1アップを解除|Menghapus buff $1
Remove cover effects|かばう効果を解除|Menghapus efek melindungi teman
Reduce %s consumption by %p|消費$1を$2軽減|Mengurangi pemakaian $1 sebanyak $2
Gain %n-cast of innate %m(?: skills)?, and %k|自身の$2と「$3」を1ターンに$1回使用可能|Dapat menggunakan $2 bawaan serta $3 sebanyak $1 kali dalam satu giliran
Gain %n-cast of innate %m(?: skills)?|自身の$2を1ターンに$1回使用可能|Dapat menggunakan $2 bawaan $1 kali dalam satu giliran
Gain %n-cast of %k|$2を1ターンに$1回使用可能|Dapat menggunakan $2 $1 kali dalam satu giliran
Gain %n uses of %k|$2を$1回使用可能|Dapat menggunakan $2 sebanyak $1 kali
Gain %c-cast %m|$2を1ターンに$1回使用可能|Dapat menggunakan $2 $1 kali dalam satu giliran
Gain %k|「$1」を得る|Memperoleh $1
Unlock %k on turn %n \[%n turns CD\]|$2ターン目に$1が使用可能（再使用まで$3ターン）|Membuka $1 pada giliran ke-$2 (cooldown $3 giliran)
Unlock %k on turn %n \[one turn CD\]|$2ターン目に$1が使用可能（再使用まで1ターン）|Membuka $1 pada giliran ke-$2 (cooldown 1 giliran)
Cast Death \(%p\) or deal physical damage \(%x \* %n = %x, %s\)|デス（$1）、または物理ダメージ（$2×$3＝$4、$5）|Menggunakan Death ($1) atau memberikan damage fisik ($2 × $3 = $4, $5)
Cast Death \(%p\) or deal physical damage \(%x, %s\)|デス（$1）、または物理ダメージ（$2、$3）|Menggunakan Death ($1) atau memberikan damage fisik ($2, $3)
Absorb %n damage \(%n per %p morale above %p\)|ダメージを$1吸収（士気$4を超えた$3ごとに$2）|Menyerap $1 damage ($2 untuk setiap $3 moral di atas $4)
Increase all stats gained from %k by %p|$1から得る全能力を$2アップ|Meningkatkan semua status dari $1 sebanyak $2
Increase physical damage dealt to broken enemies by %p|ブレイク中の敵への物理ダメージを$1アップ|Meningkatkan damage fisik terhadap musuh yang terkena BREAK sebanyak $1
Allow use of throwable items|投げるアイテムを使用可能|Dapat menggunakan item lempar
Intercept unknown damage to allies, reducing damage by %p|味方をかばってダメージ（種類不明）を受ける（$1軽減）|Melindungi teman dari damage (jenis tidak diketahui), damage berkurang $1
Intercept unknown damage to allies for %n turns, reducing damage by %p|$1ターン、味方をかばってダメージ（種類不明）を受ける（$2軽減）|Melindungi teman dari damage (jenis tidak diketahui) selama $1 giliran, damage berkurang $2
Intercept unknown damage to allies for one turn, reducing damage by %p|1ターン、味方をかばってダメージ（種類不明）を受ける（$1軽減）|Melindungi teman dari damage (jenis tidak diketahui) selama 1 giliran, damage berkurang $1
Intercept physical damage to allies for one turn, reducing damage by %p|1ターン、味方をかばって物理ダメージを受ける（$1軽減）|Melindungi teman dari damage fisik selama 1 giliran, damage berkurang $1
Intercept magical damage to allies for one turn, reducing damage by %p|1ターン、味方をかばって魔法ダメージを受ける（$1軽減）|Melindungi teman dari damage magic selama 1 giliran, damage berkurang $1
%p chance to intercept magic attacks on an ally, reducing all damage by %p|$1の確率で味方1体への魔法攻撃をかばう（全ダメージを$2軽減）|Peluang $1 untuk melindungi satu teman dari serangan magic, semua damage berkurang $2
%p chance to intercept attacks on an ally|$1の確率で味方1体への攻撃をかばう|Peluang $1 untuk melindungi satu teman dari serangan
%p chance to intercept attacks on a female ally, reducing damage by %p|$1の確率で女性の味方1体への攻撃をかばう（$2軽減）|Peluang $1 untuk melindungi satu teman perempuan dari serangan, damage berkurang $2
%p chance to intercept attacks on a female ally|$1の確率で女性の味方1体への攻撃をかばう|Peluang $1 untuk melindungi satu teman perempuan dari serangan
Defend %t \(reducing all damage by %p\)|$1をかばう（全ダメージを$2軽減）|Melindungi $1 (semua damage berkurang $2)
Mirror positive status effects from %t on the party|$1の強化効果をパーティにも与える|Menyalin buff $1 ke party
Remove Mirage|分身を解除|Menghapus Mirage
Sing|歌う|Bernyanyi
%p chance to counter physical attacks with %k|物理攻撃を受けた時、$1の確率で「$2」で反撃|Peluang $1 untuk menyerang balik dengan $2 ketika menerima serangan fisik
%p chance to counter magic attacks with %k|魔法攻撃を受けた時、$1の確率で「$2」で反撃|Peluang $1 untuk menyerang balik dengan $2 ketika menerima serangan magic
%p chance to counter physical attacks to the rest of the party with physical damage \(%x, %s\)|自分以外の味方が物理攻撃を受けた時、$1の確率で物理ダメージ（$2、$3）で反撃|Peluang $1 untuk menyerang balik dengan damage fisik ($2, $3) ketika teman lain menerima serangan fisik
%p chance to restore %n \(\+%x, Heal\) %s|$1の確率で$4を$2回復（+$3、回復力）|Peluang $1 untuk memulihkan $2 $4 (+$3, Heal)
Increase chain modifier cap \(%p\)|チェイン上限アップ（$1）|Meningkatkan batas chain ($1)
Chance to ignore fatal damage \(%p\) when HP is above %p|HPが$2を超えている時、$1の確率で致死ダメージに耐える|Peluang $1 untuk bertahan dari damage fatal ketika HP di atas $2
Increase all elements? resistance \(%p\)|全属性耐性アップ（$1）|Meningkatkan resistansi semua elemen ($1)
Increase all elemental resistances by %p|全属性耐性を$1アップ|Meningkatkan resistansi semua elemen sebanyak $1
Remove reductions to all element resistances from all allies|味方全体：全属性耐性ダウンを解除|Menghapus penurunan resistansi semua elemen dari semua teman
Remove reductions to all element resistances|全属性耐性ダウンを解除|Menghapus penurunan resistansi semua elemen
Increase physical and magic damage against %r \(%p\)|$1への物理・魔法ダメージアップ（$2）|Meningkatkan damage fisik dan magic terhadap jenis $1 ($2)
Increase equipment %s \(%p\) and magic accuracy \(%p\)|武具$1アップ（$2）、魔法命中率アップ（$3）|Meningkatkan $1 perlengkapan ($2) dan akurasi magic ($3)
Increase %s modifier of %k by %x|$2の$1倍率を$3加算|Meningkatkan pengali $1 $2 sebanyak $3
Increase %s modifier by %x \(%x per %p above %p\)|$1倍率を$2加算（$5を超えた$4ごとに$3）|Meningkatkan pengali $1 sebanyak $2 ($3 untuk setiap $4 di atas $5)
During explorations, recover %n %s and %n %s every %n steps|探索中、$5歩ごとに$2を$1、$4を$3回復|Saat eksplorasi, memulihkan $1 $2 dan $3 $4 setiap $5 langkah
Enable unit to also obtain gil when stealing|盗む時にギルも獲得|Juga memperoleh Gil ketika mencuri
Single-target healing items affect all allies|1体用の回復アイテムが味方全体に効く|Item pemulihan untuk satu target berlaku untuk semua teman
Reduce %s consumed by songs by %p|歌の消費$1を$2軽減|Mengurangi pemakaian $1 untuk lagu sebanyak $2
Choose %n targets and repeat for each:|対象を$1体選び、それぞれに次を行う：|Pilih $1 target dan ulangi untuk masing-masing:
Use %k, or %k, if used after %k|「$1」を使用（「$3」の後なら「$2」）|Menggunakan $1, atau $2 jika digunakan setelah $3
Randomly use:|次のいずれかをランダムで使用：|Menggunakan salah satu secara acak:
In morale battles, instead:|士気バトルでは代わりに：|Di battle moral, sebagai gantinya:
Replace normal attack with %k|通常攻撃が「$1」に変化|Mengganti serangan normal dengan $1
Allows you to view info on an enemy|敵1体の情報を確認できる|Dapat melihat info satu musuh
Increase %s modifier of skill effect types %n and %n by %x|スキル効果タイプ$2・$3の$1倍率を$4加算|Meningkatkan pengali $1 untuk efek skill tipe $2 dan $3 sebanyak $4
Intercept physical damage to allies, reducing damage by %p|味方をかばって物理ダメージを受ける（$1軽減）|Melindungi teman dari damage fisik, damage berkurang $1
Intercept magical damage to allies, reducing damage by %p|味方をかばって魔法ダメージを受ける（$1軽減）|Melindungi teman dari damage magic, damage berkurang $1
Intercept physical damage to allies for %n turns, reducing damage by %p|$1ターン、味方をかばって物理ダメージを受ける（$2軽減）|Melindungi teman dari damage fisik selama $1 giliran, damage berkurang $2
Intercept magical damage to allies for %n turns, reducing damage by %p|$1ターン、味方をかばって魔法ダメージを受ける（$2軽減）|Melindungi teman dari damage magic selama $1 giliran, damage berkurang $2
%p chance to intercept physical damage to allies for %n turns, reducing damage by %p|$2ターン、$1の確率で味方をかばって物理ダメージを受ける（$3軽減）|Peluang $1 untuk melindungi teman dari damage fisik selama $2 giliran, damage berkurang $3
%p chance to intercept magical damage to allies for %n turns, reducing damage by %p|$2ターン、$1の確率で味方をかばって魔法ダメージを受ける（$3軽減）|Peluang $1 untuk melindungi teman dari damage magic selama $2 giliran, damage berkurang $3
%p chance to intercept physical damage to allies for one turn, reducing damage by %p|1ターン、$1の確率で味方をかばって物理ダメージを受ける（$2軽減）|Peluang $1 untuk melindungi teman dari damage fisik selama 1 giliran, damage berkurang $2
%p chance to intercept attacks on an ally, reducing damage by %p|$1の確率で味方1体への攻撃をかばう（$2軽減）|Peluang $1 untuk melindungi satu teman dari serangan, damage berkurang $2
Increase chance of countering by %p|カウンターの発動確率を$1アップ|Meningkatkan peluang menyerang balik sebanyak $1
%p chance to counter a physical attack with an attack \(%x, %s\)|物理攻撃を受けた時、$1の確率で反撃（$2、$3）|Peluang $1 untuk menyerang balik ($2, $3) ketika menerima serangan fisik
%p chance to counter a magic attack with an attack \(%x, %s\)|魔法攻撃を受けた時、$1の確率で反撃（$2、$3）|Peluang $1 untuk menyerang balik ($2, $3) ketika menerima serangan magic
%p chance to counter a physical attack with %k|物理攻撃を受けた時、$1の確率で「$2」で反撃|Peluang $1 untuk menyerang balik dengan $2 ketika menerima serangan fisik
%p chance to counter a magic attack with %k|魔法攻撃を受けた時、$1の確率で「$2」で反撃|Peluang $1 untuk menyerang balik dengan $2 ketika menerima serangan magic
Absorb %e (?:elemental attacks|damage)|$1攻撃を吸収|Menyerap damage $1
Reduce ability cooldown by %n|アビリティの再使用までを$1ターン短縮|Mengurangi cooldown ability sebanyak $1 giliran
Normal attacks hit %n times|通常攻撃が$1回ヒット|Serangan normal mengenai target $1 kali
Enable unit to use magic \(excluding blue magic\) twice in one turn|1ターンに魔法を2回使用可能（青魔法を除く）|Dapat menggunakan magic dua kali dalam satu giliran (kecuali magic biru)
During explorations, reduce chance of encounters by %p|探索中、エンカウント率を$1ダウン|Saat eksplorasi, mengurangi peluang bertemu musuh sebanyak $1
During explorations, recover %n %s every %n steps|探索中、$3歩ごとに$2を$1回復|Saat eksplorasi, memulihkan $1 $2 setiap $3 langkah
Increase EXP gained by battles by %p|バトルで得る経験値を$1アップ|Meningkatkan EXP dari battle sebanyak $1
Increase gil obtained by %p|獲得ギルを$1アップ|Meningkatkan Gil yang diperoleh sebanyak $1
Increase drop rate of items by %p|アイテムのドロップ率を$1アップ|Meningkatkan peluang drop item sebanyak $1
Increase drop rate of rare items by %p|レアアイテムのドロップ率を$1アップ|Meningkatkan peluang drop item langka sebanyak $1
Increase drop rate of items by %p and rare items by %p|アイテムのドロップ率を$1、レアアイテムのドロップ率を$2アップ|Meningkatkan peluang drop item sebanyak $1 dan item langka sebanyak $2
Increase success rate of stealing by %p|盗む成功率を$1アップ|Meningkatkan peluang berhasil mencuri sebanyak $1
Increase healing power of items by %p|アイテムの回復量を$1アップ|Meningkatkan efek pemulihan item sebanyak $1
Steal item \(\+%p\)|アイテムを盗む（+$1）|Mencuri item (+$1)
Steal item|アイテムを盗む|Mencuri item
Steal gil|ギルを盗む|Mencuri Gil
Remove %t from fight|$1をバトルから離脱させる|Mengeluarkan $1 dari battle
Escape battle|バトルから逃げる|Melarikan diri dari battle
Reflect %n spell\(s\)|魔法を$1回反射|Memantulkan $1 magic
Nullify next spell|次の魔法を無効化|Menihilkan magic berikutnya
Enable unit to cast %n black magic spells|1ターンに黒魔法を$1回使用可能|Dapat menggunakan magic hitam $1 kali dalam satu giliran
Enable unit to cast %n white magic spells|1ターンに白魔法を$1回使用可能|Dapat menggunakan magic putih $1 kali dalam satu giliran
Enable unit to cast %n green magic spells|1ターンに緑魔法を$1回使用可能|Dapat menggunakan magic hijau $1 kali dalam satu giliran
Cost: %n %s|消費：$2 $1|Biaya: $1 $2
Crafting fee: %n Gil|クラフト費用：$1ギル|Biaya pembuatan: $1 Gil
Crafting fee: Free(?: Gil)?|クラフト費用：無料|Biaya pembuatan: gratis
Crafting fee: \? Gil|クラフト費用：不明|Biaya pembuatan: tidak diketahui
Recipe costs %n Gil|レシピの価格：$1ギル|Harga resep: $1 Gil
%n Gil|$1ギル|$1 Gil
Cast %k|「$1」を使用|Menggunakan $1
Use %k|「$1」を使用|Menggunakan $1
%p: %k|$1：$2|$1: $2
`;

// in front of the sentence, up to the colon (or a [tag])
export const FRONT = String.raw`
At the start of a battle, on brave-shift or when revived|バトル開始時、ブレイブシフト時、蘇生時|Di awal battle, saat Brave Shift, atau setelah dihidupkan kembali
At the start of a battle or on brave-shift|バトル開始時、ブレイブシフト時|Di awal battle atau saat Brave Shift
At the start of a battle or when revived|バトル開始時、蘇生時|Di awal battle atau setelah dihidupkan kembali
At the start of a battle|バトル開始時|Di awal battle
At the start of your turn|自分のターン開始時|Di awal giliran sendiri
At the start of the turn if %k is alive|$1が生存している場合、ターン開始時|Di awal giliran jika $1 masih hidup
On brave-shift|ブレイブシフト時|Saat Brave Shift
When revived|蘇生時|Setelah dihidupkan kembali
Next turn|次のターン|Giliran berikutnya
After %n turns|$1ターン後|Setelah $1 giliran
When morale is above %p \(%n uses? per battle\)|士気が$1を超えている時（1バトルに$2回）|Ketika moral di atas $1 ($2 kali per battle)
When morale is above %p|士気が$1を超えている時|Ketika moral di atas $1
When morale is below %p \(%n uses? per battle\)|士気が$1を下回っている時（1バトルに$2回）|Ketika moral di bawah $1 ($2 kali per battle)
When morale is below %p|士気が$1を下回っている時|Ketika moral di bawah $1
Apply battlefield effect to %t for %n turns when summoning %k|$3を召喚した時、フィールド効果（$1、$2ターン）|Ketika memanggil $3, efek medan battle pada $1 selama $2 giliran
Apply battlefield effect to %t for %n turns|フィールド効果（$1、$2ターン）|Efek medan battle pada $1 selama $2 giliran
\[FFBE\]|［FFBE］|[FFBE]
\[%e units\]|［$1ユニット］|[Unit $1]
\[%k units\]|［「$1」ユニット］|[Unit $1]
\[Debuffer\]|［デバッファー］|[Debuffer]
\[Buffer\]|［バッファー］|[Buffer]
\[Magic Attacker\]|［魔法アタッカー］|[Attacker Magic]
\[Physical Attacker\]|［物理アタッカー］|[Attacker Fisik]
\[Physical Tank\]|［物理タンク］|[Tank Fisik]
\[Magic Tank\]|［魔法タンク］|[Tank Magic]
\[%k\]|［$1］|[$1]
`;

// behind the sentence, taken off one at a time. c: a condition, d: how long, o: a note, t: the target
export const BACK = String.raw`
c| when armed with a single weapon \(and no shield\)|武器1つ装備時（盾なし）|ketika hanya 1 senjata digunakan (tanpa perisai)
c| when armed with a single one-handed weapon \(and no shield\)|片手用武器1つ装備時（盾なし）|ketika hanya 1 senjata satu tangan digunakan (tanpa perisai)
c| when armed with a single two-handed weapon|両手用武器1つ装備時|ketika 1 senjata dua tangan digunakan
c| when armed with a single weapon|武器1つ装備時|ketika hanya 1 senjata digunakan
c| when armed with two weapons|武器2つ装備時|ketika 2 senjata digunakan
c| when using two one-handed weapons|片手用武器2つ装備時|ketika 2 senjata satu tangan digunakan
c| when armed with a single %w|$1を1つだけ装備時|ketika hanya 1 $1 digunakan
c| when single wielding any weapon with or without shield|武器1つ装備時（盾の有無を問わない）|ketika hanya 1 senjata digunakan (dengan atau tanpa perisai)
c| when single wielding any weapon|武器1つ装備時|ketika hanya 1 senjata digunakan
c| when dual wielding|二刀流時|ketika 2 senjata digunakan
c| when unarmed|素手の時|ketika tanpa senjata
c| when equipped with an? %w|$1装備時|ketika $1 digunakan
c| when equipped with an? %e %w|$1の$2装備時|ketika $2 berelemen $1 digunakan
c| when %s drops below %p|$1が$2を下回った時|ketika $1 turun di bawah $2
d| next turn|次のターンに発動|pada giliran berikutnya
d| for %n turns?|$1ターン|selama $1 giliran
d| for one turn|1ターン|selama 1 giliran
d| for this fight|このバトル中|selama battle ini
d| for this turn only|このターンのみ|hanya pada giliran ini
d| for the next skill|次のスキルのみ|untuk skill berikutnya
d| during battle|バトル中|selama battle
d| while singing|歌っている間|selama bernyanyi
d| after a one turn timed delay|1ターン後に発動|aktif setelah 1 giliran
d| after a %n turns? timed delay|$1ターン後に発動|aktif setelah $1 giliran
d| after a one turn jump delay|ジャンプ、1ターン後に着地|mendarat 1 giliran setelah melompat
d| after a %n turns? jump delay|ジャンプ、$1ターン後に着地|mendarat $1 giliran setelah melompat
d| after a one turn delay|1ターン後|setelah 1 giliran
d| after a %n turns? delay|$1ターン後|setelah $1 giliran
d| at the start of your turn|自分のターン開始時|di awal giliran sendiri
d| at the start of a battle, on brave-shift or when revived|バトル開始時、ブレイブシフト時、蘇生時|di awal battle, saat Brave Shift, atau setelah dihidupkan kembali
d| at the start of a battle or when revived|バトル開始時、蘇生時|di awal battle atau setelah dihidupkan kembali
d| at the start of a battle|バトル開始時|di awal battle
d| per turn|毎ターン|setiap giliran
d| at the beginning of the turn|ターン開始時|di awal giliran
o| \(can not be removed\)|解除不可|tidak dapat dihapus
o| \(ignore cover\)|かばう無視|mengabaikan cover
o| \(ignore reflect\)|リフレク無視|mengabaikan reflect
o| \(ignores death resist\)|即死耐性無視|mengabaikan resistansi death
o| \[Ignore parameter limit\]|能力上限を無視|mengabaikan batas parameter
o| with bonus BREAK damage|ブレイクダメージボーナス|bonus damage BREAK
o| \(%n uses?\)|$1回|$1 kali
o| \(max %n times?\)|最大$1回|maksimal $1 kali
o| \(max %n / turn\)|1ターンに最大$1回|maksimal $1 kali per giliran
o| \(max %nx\)|最大$1回|maksimal $1 kali
o| \(%p chance to miss\)|$1の確率で外れる|peluang meleset $1
o| \(%p\)|$1|$1
o| \(Not stackable\)|重複不可|tidak dapat ditumpuk
t| (?:to|on|for|from) %t|$1|$1
`;
