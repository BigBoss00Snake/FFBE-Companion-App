// fx-lines.js: the effect sentences, English | Japanese | Indonesian | Spanish, one per line. Read by fx-lang.js; loaded only when the site
// is not in English. The English column is a pattern: %n number, %x 3.5x, %p 20%, %s stats, %e elements, %a ailments, %r races,
// %w equipment, %t target, %k names. $1… are those pieces in the English order; @1 (Spanish) with its article, "al fuego"; {…} is left out when its piece is missing.
// The target, the duration, the condition and the notes are not written here: BACK takes them off first.
export const BASE = String.raw`
Increase %s by %p|$1を$2アップ|Meningkatkan $1 sebanyak $2|Aumenta $1 un $2
Increase %s by %n|$1を$2アップ|Meningkatkan $1 sebanyak $2|Aumenta $1 en $2
Increase %s \(%p\)|$1アップ（$2）|Meningkatkan $1 ($2)|Aumenta $1 ($2)
Increase %s \(%p\) and %s \(%p\)|$1アップ（$2）、$3アップ（$4）|Meningkatkan $1 ($2) dan $3 ($4)|Aumenta $1 ($2) y $3 ($4)
Increase %s|$1アップ|Meningkatkan $1|Aumenta $1
Increase %s by %n and %s by %n|$1を$2、$3を$4アップ|Meningkatkan $1 sebanyak $2, serta $3 sebanyak $4|Aumenta $1 en $2 y $3 en $4
Increase %s by %p and %s by %p|$1を$2、$3を$4アップ|Meningkatkan $1 sebanyak $2, serta $3 sebanyak $4|Aumenta $1 un $2 y $3 un $4
Increase %s by %p, %s by %p and %s by %p|$1を$2、$3を$4、$5を$6アップ|Meningkatkan $1 sebanyak $2, $3 sebanyak $4, dan $5 sebanyak $6|Aumenta $1 un $2, $3 un $4 y $5 un $6
Increase %s by %p, %s by %p, %s by %p and %s by %p|$1を$2、$3を$4、$5を$6、$7を$8アップ|Meningkatkan $1 sebanyak $2, $3 sebanyak $4, $5 sebanyak $6, dan $7 sebanyak $8|Aumenta $1 un $2, $3 un $4, $5 un $6 y $7 un $8
Reduce %s by %p|$1を$2ダウン|Mengurangi $1 sebanyak $2|Reduce $1 un $2
Reduce %s by %p and %s by %p|$1を$2、$3を$4ダウン|Mengurangi $1 sebanyak $2, serta $3 sebanyak $4|Reduce $1 un $2 y $3 un $4
Reduce %s by %p, %s by %p and %s by %p|$1を$2、$3を$4、$5を$6ダウン|Mengurangi $1 sebanyak $2, $3 sebanyak $4, dan $5 sebanyak $6|Reduce $1 un $2, $3 un $4 y $5 un $6
Increase static %s \(%n\)|$1の基本値アップ（$2）|Meningkatkan nilai dasar $1 ($2)|Aumenta el valor base de $1 ($2)
Increase equipment %s by %p|武具$1を$2アップ|Meningkatkan $1 perlengkapan sebanyak $2|Aumenta $1 del equipo un $2
Increase equipment %s \(%p\)|武具$1アップ（$2）|Meningkatkan $1 perlengkapan ($2)|Aumenta $1 del equipo ($2)
Increase equipment %s \(%p\) and physical accuracy \(%p\)|武具$1アップ（$2）、物理命中率アップ（$3）|Meningkatkan $1 perlengkapan ($2) dan akurasi fisik ($3)|Aumenta $1 del equipo ($2) y la precisión física ($3)
Increase %s by an additional %p \(max %p\)|$1をさらに$2アップ（最大$3）|Meningkatkan $1 sebanyak $2 lagi (maksimal $3)|Aumenta $1 un $2 adicional (máx. $3)
Increase %s damage by %p|$1ダメージを$2アップ|Meningkatkan damage $1 sebanyak $2|Aumenta el daño de $1 un $2
Increase %s damage \(%p\)|$1ダメージアップ（$2）|Meningkatkan damage $1 ($2)|Aumenta el daño de $1 ($2)
Increase %s damage|$1ダメージアップ|Meningkatkan damage $1|Aumenta el daño de $1
Increase resistance to %e by %p|$1耐性を$2アップ|Meningkatkan resistansi $1 sebanyak $2|Aumenta la resistencia @1 un $2
Increase resistance to %e by %p and (?:resistance to )?%e by %p|$1耐性を$2、$3耐性を$4アップ|Meningkatkan resistansi $1 sebanyak $2 dan resistansi $3 sebanyak $4|Aumenta la resistencia @1 un $2 y la resistencia @3 un $4
Reduce resistance to %e by %p|$1耐性を$2ダウン|Mengurangi resistansi $1 sebanyak $2|Reduce la resistencia @1 un $2
Reduce resistance to %e by %p and (?:resistance to )?%e by %p|$1耐性を$2、$3耐性を$4ダウン|Mengurangi resistansi $1 sebanyak $2 dan resistansi $3 sebanyak $4|Reduce la resistencia @1 un $2 y la resistencia @3 un $4
Increase resistance to all elements by %p|全属性耐性を$1アップ|Meningkatkan resistansi semua elemen sebanyak $1|Aumenta la resistencia a todos los elementos un $1
Reduce resistance to all elements by %p|全属性耐性を$1ダウン|Mengurangi resistansi semua elemen sebanyak $1|Reduce la resistencia a todos los elementos un $1
Increase %e resistance|$1耐性アップ|Meningkatkan resistansi $1|Aumenta la resistencia @1
Increase %e resistance by %p|$1耐性を$2アップ|Meningkatkan resistansi $1 sebanyak $2|Aumenta la resistencia @1 un $2
Increase resistance to %a by %p|$1耐性を$2アップ|Meningkatkan resistansi terhadap $1 sebanyak $2|Aumenta la resistencia @1 un $2
Increase %a resistance by %p|$1耐性を$2アップ|Meningkatkan resistansi terhadap $1 sebanyak $2|Aumenta la resistencia @1 un $2
Increase resistance to all status effects by %p|全状態異常耐性を$1アップ|Meningkatkan resistansi terhadap semua status abnormal sebanyak $1|Aumenta la resistencia a todos los estados alterados un $1
Reduce resistance to %a by %p|$1耐性を$2ダウン|Mengurangi resistansi terhadap $1 sebanyak $2|Reduce la resistencia @1 un $2
Increase break resistance to %s by %p|$1ダウン耐性を$2アップ|Meningkatkan resistansi terhadap penurunan $1 sebanyak $2|Aumenta la resistencia a las reducciones de $1 un $2
Inflict %a \(\+%p %s\)|$1を付与（$3+$2）|Memberikan status $1 (+$2 $3)|Inflige $1 (+$2 $3)
Inflict %a|$1を付与|Memberikan status $1|Inflige $1
Inflict all status effects|全状態異常を付与|Memberikan semua status abnormal|Inflige todos los estados alterados
Inflict one random status effect|ランダムな状態異常を1種付与|Memberikan 1 status abnormal acak|Inflige un estado alterado al azar
Inflict %n random status effects|ランダムな状態異常を$1種付与|Memberikan $1 status abnormal acak|Inflige $1 estados alterados al azar
Cure %a|$1を回復|Menyembuhkan status $1|Cura $1
Cure all status effects after battle|バトル後に全状態異常を回復|Menyembuhkan semua status abnormal setelah battle|Cura todos los estados alterados tras el combate
Cure all status effects|全状態異常を回復|Menyembuhkan semua status abnormal|Cura todos los estados alterados
Remove %a|$1を解除|Menghapus status $1|Elimina $1
Physical(\*)? damage \(%x, %s\)|物理{*$1}ダメージ（$2、$3）|Damage fisik{*$1} ($2, $3)|Daño físico{*$1} ($2, $3)
Physical(\*)? %e damage \(%x, %s\)|$2物理{*$1}ダメージ（$3、$4）|Damage fisik{*$1} $2 ($3, $4)|Daño físico{*$1} de $2 ($3, $4)
Magic(\*)? damage \(%x, %s\)|魔法{*$1}ダメージ（$2、$3）|Damage magic{*$1} ($2, $3)|Daño mágico{*$1} ($2, $3)
Magic(\*)? %e damage \(%x, %s\)|$2魔法{*$1}ダメージ（$3、$4）|Damage magic{*$1} $2 ($3, $4)|Daño mágico{*$1} de $2 ($3, $4)
Hybrid(\*)? damage \(%x, %s\)|ハイブリッド{*$1}ダメージ（$2、$3）|Damage hibrida{*$1} ($2, $3)|Daño híbrido{*$1} ($2, $3)
Hybrid(\*)? %e damage \(%x, %s\)|$2ハイブリッド{*$1}ダメージ（$3、$4）|Damage hibrida{*$1} $2 ($3, $4)|Daño híbrido{*$1} de $2 ($3, $4)
Physical(\*)? damage \(%x \* %n = %x, %s\)|物理{*$1}ダメージ（$2×$3＝$4、$5）|Damage fisik{*$1} ($2 × $3 = $4, $5)|Daño físico{*$1} ($2 × $3 = $4, $5)
Physical(\*)? %e damage \(%x \* %n = %x, %s\)|$2物理{*$1}ダメージ（$3×$4＝$5、$6）|Damage fisik{*$1} $2 ($3 × $4 = $5, $6)|Daño físico{*$1} de $2 ($3 × $4 = $5, $6)
Magic(\*)? damage \(%x \* %n = %x, %s\)|魔法{*$1}ダメージ（$2×$3＝$4、$5）|Damage magic{*$1} ($2 × $3 = $4, $5)|Daño mágico{*$1} ($2 × $3 = $4, $5)
Magic(\*)? %e damage \(%x \* %n = %x, %s\)|$2魔法{*$1}ダメージ（$3×$4＝$5、$6）|Damage magic{*$1} $2 ($3 × $4 = $5, $6)|Daño mágico{*$1} de $2 ($3 × $4 = $5, $6)
Hybrid(\*)? damage \(%x \* %n = %x, %s\)|ハイブリッド{*$1}ダメージ（$2×$3＝$4、$5）|Damage hibrida{*$1} ($2 × $3 = $4, $5)|Daño híbrido{*$1} ($2 × $3 = $4, $5)
Hybrid(\*)? %e damage \(%x \* %n = %x, %s\)|$2ハイブリッド{*$1}ダメージ（$3×$4＝$5、$6）|Damage hibrida{*$1} $2 ($3 × $4 = $5, $6)|Daño híbrido{*$1} de $2 ($3 × $4 = $5, $6)
Magic(\*)? %e damage \(EvoMAG \* \(%x %s \+ %x %s\)\)|$2魔法{*$1}ダメージ（召喚魔力×（$4 $3＋$6 $5））|Damage magic{*$1} $2 (EVO MAG × ($3 $4 + $5 $6))|Daño mágico{*$1} de $2 (MAG EVO × ($3 $4 + $5 $6))
Magic(\*)? damage \(EvoMAG \* \(%x %s \+ %x %s\)\)|魔法{*$1}ダメージ（召喚魔力×（$3 $2＋$5 $4））|Damage magic{*$1} (EVO MAG × ($2 $3 + $4 $5))|Daño mágico{*$1} (MAG EVO × ($2 $3 + $4 $5))
Physical(\*)? damage \(%x %s at %p morale to %x %s at %p morale\)|物理{*$1}ダメージ（士気$4で$3 $2〜士気$7で$6 $5）|Damage fisik{*$1} ($2 $3 pada moral $4 hingga $5 $6 pada moral $7)|Daño físico{*$1} ($2 $3 con $4 de moral a $5 $6 con $7 de moral)
Physical(\*)? %e damage \(%x %s at %p morale to %x %s at %p morale\)|$2物理{*$1}ダメージ（士気$5で$4 $3〜士気$8で$7 $6）|Damage fisik{*$1} $2 ($3 $4 pada moral $5 hingga $6 $7 pada moral $8)|Daño físico{*$1} de $2 ($3 $4 con $5 de moral a $6 $7 con $8 de moral)
Magic(\*)? damage \(%x %s at %p morale to %x %s at %p morale\)|魔法{*$1}ダメージ（士気$4で$3 $2〜士気$7で$6 $5）|Damage magic{*$1} ($2 $3 pada moral $4 hingga $5 $6 pada moral $7)|Daño mágico{*$1} ($2 $3 con $4 de moral a $5 $6 con $7 de moral)
Magic(\*)? %e damage \(%x %s at %p morale to %x %s at %p morale\)|$2魔法{*$1}ダメージ（士気$5で$4 $3〜士気$8で$7 $6）|Damage magic{*$1} $2 ($3 $4 pada moral $5 hingga $6 $7 pada moral $8)|Daño mágico{*$1} de $2 ($3 $4 con $5 de moral a $6 $7 con $8 de moral)
Physical(\*)? damage \(%x, %s\) with consecutive damage increase \(max\. %n times, \+%x %s each, %x total\)|連続使用で威力が上がる物理{*$1}ダメージ（$2、$3。1回ごとに$6+$5、最大$4回、合計$7）|Damage fisik{*$1} yang meningkat jika digunakan berturut-turut ($2, $3; +$5 $6 setiap kali, maksimal $4 kali, total $7)|Daño físico{*$1} que aumenta con el uso consecutivo ($2, $3; +$5 $6 cada vez, máx. $4 veces, $7 en total)
Physical(\*)? %e damage \(%x, %s\) with consecutive damage increase \(max\. %n times, \+%x %s each, %x total\)|連続使用で威力が上がる$2物理{*$1}ダメージ（$3、$4。1回ごとに$7+$6、最大$5回、合計$8）|Damage fisik{*$1} $2 yang meningkat jika digunakan berturut-turut ($3, $4; +$6 $7 setiap kali, maksimal $5 kali, total $8)|Daño físico{*$1} de $2 que aumenta con el uso consecutivo ($3, $4; +$6 $7 cada vez, máx. $5 veces, $8 en total)
Magic(\*)? damage \(%x, %s\) with consecutive damage increase \(max\. %n times, \+%x %s each, %x total\)|連続使用で威力が上がる魔法{*$1}ダメージ（$2、$3。1回ごとに$6+$5、最大$4回、合計$7）|Damage magic{*$1} yang meningkat jika digunakan berturut-turut ($2, $3; +$5 $6 setiap kali, maksimal $4 kali, total $7)|Daño mágico{*$1} que aumenta con el uso consecutivo ($2, $3; +$5 $6 cada vez, máx. $4 veces, $7 en total)
Magic(\*)? %e damage \(%x, %s\) with consecutive damage increase \(max\. %n times, \+%x %s each, %x total\)|連続使用で威力が上がる$2魔法{*$1}ダメージ（$3、$4。1回ごとに$7+$6、最大$5回、合計$8）|Damage magic{*$1} $2 yang meningkat jika digunakan berturut-turut ($3, $4; +$6 $7 setiap kali, maksimal $5 kali, total $8)|Daño mágico{*$1} de $2 que aumenta con el uso consecutivo ($3, $4; +$6 $7 cada vez, máx. $5 veces, $8 en total)
Physical damage \(%x, %s\) as %s drain|物理ダメージ（$1、$2）、$3吸収|Damage fisik ($1, $2) yang menyerap $3|Daño físico ($1, $2) que absorbe $3
Physical %e damage \(%x, %s\) as %s drain|$1物理ダメージ（$2、$3）、$4吸収|Damage fisik $1 ($2, $3) yang menyerap $4|Daño físico de $1 ($2, $3) que absorbe $4
Magic damage \(%x, %s\) as %s drain|魔法ダメージ（$1、$2）、$3吸収|Damage magic ($1, $2) yang menyerap $3|Daño mágico ($1, $2) que absorbe $3
Magic %e damage \(%x, %s\) as %s drain|$1魔法ダメージ（$2、$3）、$4吸収|Damage magic $1 ($2, $3) yang menyerap $4|Daño mágico de $1 ($2, $3) que absorbe $4
Hybrid damage \(%x, %s\) as %s drain|ハイブリッドダメージ（$1、$2）、$3吸収|Damage hibrida ($1, $2) yang menyerap $3|Daño híbrido ($1, $2) que absorbe $3
Physical %e damage \(%x, %x to %r monsters, %s\)|$1物理ダメージ（$2、$4には$3、$5）|Damage fisik $1 ($2, $3 terhadap jenis $4, $5)|Daño físico de $1 ($2, $3 contra $4, $5)
Magic %e damage \(%x, %x to %r monsters, %s\)|$1魔法ダメージ（$2、$4には$3、$5）|Damage magic $1 ($2, $3 terhadap jenis $4, $5)|Daño mágico de $1 ($2, $3 contra $4, $5)
Hybrid damage \(%x %s at %p morale to %x %s at %p morale\)|ハイブリッドダメージ（士気$3で$2 $1〜士気$6で$5 $4）|Damage hibrida ($1 $2 pada moral $3 hingga $4 $5 pada moral $6)|Daño híbrido ($1 $2 con $3 de moral a $4 $5 con $6 de moral)
Cast Death \(%p\) or deal magic damage \(%x \* %n = %x, %s\)|デス（$1）、または魔法ダメージ（$2×$3＝$4、$5）|Menggunakan Death ($1) atau memberikan damage magic ($2 × $3 = $4, $5)|Lanza Muerte ($1) o inflige daño mágico ($2 × $3 = $4, $5)
Increase magic damage dealt to broken enemies by %p|ブレイク中の敵への魔法ダメージを$1アップ|Meningkatkan damage magic terhadap musuh yang terkena BREAK sebanyak $1|Aumenta un $1 el daño mágico contra enemigos en BREAK
Absorb all elemental damage|全属性ダメージを吸収|Menyerap semua damage elemen|Absorbe todo el daño elemental
Increase physical evasion \(%p\)|物理回避アップ（$1）|Meningkatkan peluang menghindari serangan fisik ($1)|Aumenta la evasión física ($1)
Physical damage \(%x, %x to %r monsters, %s\)|物理ダメージ（$1、$3には$2、$4）|Damage fisik ($1, $2 terhadap jenis $3, $4)|Daño físico ($1, $2 contra $3, $4)
Magic damage \(%x, %x to %r monsters, %s\)|魔法ダメージ（$1、$3には$2、$4）|Damage magic ($1, $2 terhadap jenis $3, $4)|Daño mágico ($1, $2 contra $3, $4)
Sacrifice %p %s to deal physical damage \(%x, %s\)|$2を$1消費して物理ダメージ（$3、$4）|Mengorbankan $1 $2 untuk memberikan damage fisik ($3, $4)|Sacrifica un $1 de $2 para infligir daño físico ($3, $4)
Sacrifice %p %s to deal physical %e damage \(%x, %s\)|$2を$1消費して$3物理ダメージ（$4、$5）|Mengorbankan $1 $2 untuk memberikan damage fisik $3 ($4, $5)|Sacrifica un $1 de $2 para infligir daño físico de $3 ($4, $5)
Sacrifice %p %s to deal magic damage \(%x, %s\)|$2を$1消費して魔法ダメージ（$3、$4）|Mengorbankan $1 $2 untuk memberikan damage magic ($3, $4)|Sacrifica un $1 de $2 para infligir daño mágico ($3, $4)
Sacrifice %p %s to deal magic %e damage \(%x, %s\)|$2を$1消費して$3魔法ダメージ（$4、$5）|Mengorbankan $1 $2 untuk memberikan damage magic $3 ($4, $5)|Sacrifica un $1 de $2 para infligir daño mágico de $3 ($4, $5)
Sacrifice %t to restore %p %s and %p %s|$1を犠牲にして$3を$2、$5を$4回復|Mengorbankan $1 untuk memulihkan $2 $3 dan $4 $5|Sacrifica a $1 para recuperar un $2 de $3 y un $4 de $5
Consume all %s to deal magic(\*)? %e damage \(%x, %s\) with \(%x, consumed %s\) bonus damage|$1をすべて消費して$3魔法{*$2}ダメージ（$4、$5）、消費した$7による追加ダメージ（$6）|Menghabiskan semua $1 untuk memberikan damage magic{*$2} $3 ($4, $5) dengan bonus damage ($6, $7 yang dihabiskan)|Consume $1 por completo para infligir daño mágico{*$2} de $3 ($4, $5) con daño adicional ($6, $7 consumidos)
Consume all %s to deal magic(\*)? damage \(%x, %s\) with \(%x, consumed %s\) bonus damage|$1をすべて消費して魔法{*$2}ダメージ（$3、$4）、消費した$6による追加ダメージ（$5）|Menghabiskan semua $1 untuk memberikan damage magic{*$2} ($3, $4) dengan bonus damage ($5, $6 yang dihabiskan)|Consume $1 por completo para infligir daño mágico{*$2} ($3, $4) con daño adicional ($5, $6 consumidos)
%n physical attacks \(%x each, %x total, %s\)|物理攻撃$1回（1回$2、合計$3、$4）|$1 serangan fisik (masing-masing $2, total $3, $4)|$1 ataques físicos ($2 cada uno, $3 en total, $4)
%n physical attacks \(%x each, %x avg, %s\)|物理攻撃$1回（1回$2、平均$3、$4）|$1 serangan fisik (masing-masing $2, rata-rata $3, $4)|$1 ataques físicos ($2 cada uno, $3 de media, $4)
Fixed(\*)? damage \(%n\)|固定{*$1}ダメージ（$2）|Damage tetap{*$1} ($2)|Daño fijo{*$1} ($2)
Fixed(\*)? %e damage \(%n\)|$2固定{*$1}ダメージ（$3）|Damage tetap{*$1} $2 ($3)|Daño fijo{*$1} de $2 ($3)
%p %s damage|$2の$1分のダメージ|Damage sebesar $1 $2|Daño equivalente al $1 de $2
Increase %e physical damage by %p and %e physical damage by %p|$1物理ダメージを$2、$3物理ダメージを$4アップ|Meningkatkan damage fisik $1 sebanyak $2, serta $3 sebanyak $4|Aumenta el daño físico de $1 un $2 y el de $3 un $4
Increase %e magic damage by %p and %e magic damage by %p|$1魔法ダメージを$2、$3魔法ダメージを$4アップ|Meningkatkan damage magic $1 sebanyak $2, serta $3 sebanyak $4|Aumenta el daño mágico de $1 un $2 y el de $3 un $4
Increase %e physical damage by %p|$1物理ダメージを$2アップ|Meningkatkan damage fisik $1 sebanyak $2|Aumenta el daño físico de $1 un $2
Increase %e magic damage by %p|$1魔法ダメージを$2アップ|Meningkatkan damage magic $1 sebanyak $2|Aumenta el daño mágico de $1 un $2
Increase %e physical damage|$1物理ダメージアップ|Meningkatkan damage fisik $1|Aumenta el daño físico de $1
Increase %e magic damage|$1魔法ダメージアップ|Meningkatkan damage magic $1|Aumenta el daño mágico de $1
Increase all physical elemental(?: damage)? physical damage by %p|全属性の物理ダメージを$1アップ|Meningkatkan damage fisik semua elemen sebanyak $1|Aumenta el daño físico de todos los elementos un $1
Increase all magic elemental(?: damage)? magic damage by %p|全属性の魔法ダメージを$1アップ|Meningkatkan damage magic semua elemen sebanyak $1|Aumenta el daño mágico de todos los elementos un $1
Increase physical and magic damage against all races by %p|全種族への物理・魔法ダメージを$1アップ|Meningkatkan damage fisik dan magic terhadap semua jenis sebanyak $1|Aumenta el daño físico y mágico contra todas las razas un $1
Increase physical damage against all races by %p|全種族への物理ダメージを$1アップ|Meningkatkan damage fisik terhadap semua jenis sebanyak $1|Aumenta el daño físico contra todas las razas un $1
Increase magic damage against all races by %p|全種族への魔法ダメージを$1アップ|Meningkatkan damage magic terhadap semua jenis sebanyak $1|Aumenta el daño mágico contra todas las razas un $1
Increase physical and magic damage against %r by %p|$1への物理・魔法ダメージを$2アップ|Meningkatkan damage fisik dan magic terhadap jenis $1 sebanyak $2|Aumenta el daño físico y mágico contra $1 un $2
Increase physical damage against %r by %p|$1への物理ダメージを$2アップ|Meningkatkan damage fisik terhadap jenis $1 sebanyak $2|Aumenta el daño físico contra $1 un $2
Increase magic damage against %r by %p|$1への魔法ダメージを$2アップ|Meningkatkan damage magic terhadap jenis $1 sebanyak $2|Aumenta el daño mágico contra $1 un $2
Reduce physical damage from %r \(%p\) done|$1から受ける物理ダメージを軽減（$2）|Mengurangi damage fisik dari jenis $1 ($2)|Reduce el daño físico recibido de $1 ($2)
Reduce magic damage from %r \(%p\) done|$1から受ける魔法ダメージを軽減（$2）|Mengurangi damage magic dari jenis $1 ($2)|Reduce el daño mágico recibido de $1 ($2)
Increase damage dealt by jump attacks by %p|ジャンプ系アビリティのダメージを$1アップ|Meningkatkan damage ability Jump sebanyak $1|Aumenta el daño de los ataques de salto un $1
Increase damage received from %w by %p|$1で受けるダメージを$2アップ|Meningkatkan damage yang diterima dari $1 sebanyak $2|Aumenta el daño recibido de $1 un $2
Usable from turn %n,? %n-turn cooldown|$1ターン目から使用可能、再使用まで$2ターン|Dapat digunakan mulai giliran ke-$1, cooldown $2 giliran|Disponible desde el turno $1, tiempo de espera de $2 turnos
\[%n turns? cooldown, available on turn %n\]|［$2ターン目から使用可能、再使用まで$1ターン］|[Dapat digunakan mulai giliran ke-$2, cooldown $1 giliran]|[Disponible desde el turno $2, tiempo de espera de $1 turnos]
\[%n uses? per battle\]|［1バトルに$1回］|[$1 kali per battle]|[$1 usos por combate]
Increase %s gauge by %n|$1ゲージを$2増加|Mengisi bar $1 sebanyak $2|Aumenta la barra de $1 en $2
Increase %s gauge by %n per turn|毎ターン$1ゲージを$2増加|Mengisi bar $1 sebanyak $2 setiap giliran|Aumenta la barra de $1 en $2 cada turno
Reduce %s gauge by %n|$1ゲージを$2減少|Mengurangi bar $1 sebanyak $2|Reduce la barra de $1 en $2
Increase the limit burst gauge fill rate by %p|LBゲージの上昇量を$1アップ|Meningkatkan kecepatan pengisian bar LB sebanyak $1|Aumenta la velocidad de carga de la barra de EL un $1
Transfer %s gauge to another unit|$1ゲージを他のユニットに渡す|Memindahkan bar $1 ke unit lain|Transfiere la barra de $1 a otra unidad
Fill esper gauge by %n|召喚ゲージを$1増加|Mengisi bar esper sebanyak $1|Llena la barra de esper en $1
Add %e element \(%p\) to physical attacks|物理攻撃に$1を付与（$2）|Memberikan elemen $1 ($2) pada serangan fisik|Añade el elemento $1 ($2) a los ataques físicos
Remove every element added to physical attacks|物理攻撃に付与された属性をすべて解除|Menghapus semua elemen yang ditambahkan ke serangan fisik|Elimina todos los elementos añadidos a los ataques físicos
Remove the %e elements? added to physical attacks|物理攻撃に付与された$1を解除|Menghapus elemen $1 yang ditambahkan ke serangan fisik|Elimina el elemento $1 añadido a los ataques físicos
Recover %s \(%p\) per turn|毎ターン$1を回復（$2）|Memulihkan $1 ($2) setiap giliran|Recupera $1 ($2) cada turno
Restore %n %s|$2を$1回復|Memulihkan $1 $2|Recupera $1 de $2
Restore %n %s and %n %s|$2を$1、$4を$3回復|Memulihkan $1 $2 dan $3 $4|Recupera $1 de $2 y $3 de $4
Restore %p %s|$2を$1回復|Memulihkan $1 $2|Recupera un $1 de $2
Restore %p %s and %p %s|$2を$1、$4を$3回復|Memulihkan $1 $2 dan $3 $4|Recupera un $1 de $2 y un $3 de $4
Restore %n \(\+%x, Heal\) %s|$3を$1回復（+$2、回復力）|Memulihkan $1 $3 (+$2, Heal)|Recupera $1 (+$2, curación) de $3
Restore %n \(\+%x, Heal\) %s per turn|毎ターン$3を$1回復（+$2、回復力）|Memulihkan $1 $3 (+$2, Heal) setiap giliran|Recupera $1 (+$2, curación) de $3 cada turno
Restore %n %s per turn|毎ターン$2を$1回復|Memulihkan $1 $2 setiap giliran|Recupera $1 de $2 cada turno
Restore %n %s split over %n turns|$3ターンかけて$2を合計$1回復|Memulihkan total $1 $2 selama $3 giliran|Recupera $1 de $2 repartidos en $3 turnos
Restore %n \(\+%x, Heal\) %s split over %n turns|$4ターンかけて$3を合計$1回復（+$2、回復力）|Memulihkan total $1 $3 (+$2, Heal) selama $4 giliran|Recupera $1 (+$2, curación) de $3 repartidos en $4 turnos
Regenerate %n %s per turn|毎ターン$2を$1回復|Memulihkan $1 $2 setiap giliran|Recupera $1 de $2 cada turno
Increase physical accuracy by %p|物理命中率を$1アップ|Meningkatkan akurasi fisik sebanyak $1|Aumenta la precisión física un $1
Increase crit\. chance by %p|クリティカル率を$1アップ|Meningkatkan peluang critical sebanyak $1|Aumenta la probabilidad de golpe crítico un $1
Reduce damage taken by %p|受けるダメージを$1軽減|Mengurangi damage yang diterima sebanyak $1|Reduce el daño recibido un $1
Reduce damage taken from physical attacks(?: taken)? by %p|受ける物理ダメージを$1軽減|Mengurangi damage fisik yang diterima sebanyak $1|Reduce el daño físico recibido un $1
Reduce damage taken by magic attacks by %p|受ける魔法ダメージを$1軽減|Mengurangi damage magic yang diterima sebanyak $1|Reduce el daño mágico recibido un $1
%p chance of evading physical attacks|物理攻撃を$1の確率で回避|Peluang $1 untuk menghindari serangan fisik|$1 de probabilidad de esquivar ataques físicos
%p chance of evading magic attacks|魔法攻撃を$1の確率で回避|Peluang $1 untuk menghindari serangan magic|$1 de probabilidad de esquivar ataques mágicos
Dodge %n physical attacks?|物理攻撃を$1回回避|Menghindari $1 serangan fisik|Esquiva ataques físicos ($1)
Increase maximum chain modifier by %p|チェイン上限を$1アップ|Meningkatkan batas chain sebanyak $1|Aumenta el límite de cadena un $1
Increase chain modifier cap \(%p\) when dual wielding; ignores parameter limit|二刀流時：チェイン上限アップ（$1、能力上限を無視）|Meningkatkan batas chain ($1) ketika 2 senjata digunakan (mengabaikan batas parameter)|Aumenta el límite de cadena ($1) al llevar dos armas; ignora el límite de parámetros
Increase the speed at which non-elemental chains stack by %p|無属性チェインの上昇量を$1アップ|Meningkatkan kecepatan naiknya chain tanpa elemen sebanyak $1|Aumenta un $1 la velocidad a la que crecen las cadenas sin elemento
Increase the speed at which %e chains stack by %p|$1チェインの上昇量を$2アップ|Meningkatkan kecepatan naiknya chain elemen $1 sebanyak $2|Aumenta un $2 la velocidad a la que crecen las cadenas de $1
Increase the speed at which elemental chains stack by %p|属性チェインの上昇量を$1アップ|Meningkatkan kecepatan naiknya chain elemen sebanyak $1|Aumenta un $1 la velocidad a la que crecen las cadenas elementales
Allow this skill to chain by itself|このスキルだけでチェインが可能|Skill ini dapat membentuk chain sendiri|Permite que esta habilidad forme cadena por sí sola
Increase chance of being targeted by %p|狙われる確率を$1アップ|Meningkatkan peluang menjadi target musuh sebanyak $1|Aumenta la probabilidad de ser atacado un $1
Reduce chance of being targeted by %p|狙われる確率を$1ダウン|Mengurangi peluang menjadi target musuh sebanyak $1|Reduce la probabilidad de ser atacado un $1
Increase %s modifier by %x|$1倍率を$2加算|Meningkatkan pengali $1 sebanyak $2|Aumenta el multiplicador de $1 en $2
Increase ability modifier by %x|アビリティ倍率を$1加算|Meningkatkan pengali ability sebanyak $1|Aumenta el multiplicador de las habilidades en $1
Increase ability modifier of %k by %x|$1の倍率を$2加算|Meningkatkan pengali $1 sebanyak $2|Aumenta el multiplicador de $1 en $2
Increase ability modifier of %k by %x \(%x per %p above %p\)|$1の倍率を$2加算（$5を超えた$4ごとに$3）|Meningkatkan pengali $1 sebanyak $2 ($3 untuk setiap $4 di atas $5)|Aumenta el multiplicador de $1 en $2 ($3 por cada $4 por encima del $5)
Increase ability modifier of morale-based damage by %x \(%x per %p above %p\)|士気で変わるダメージのアビリティ倍率を$1加算（$4を超えた$3ごとに$2）|Meningkatkan pengali ability untuk damage berbasis moral sebanyak $1 ($2 untuk setiap $3 di atas $4)|Aumenta el multiplicador del daño basado en la moral en $1 ($2 por cada $3 por encima del $4)
Increase %s modifier of morale-based damage by %x \(%x per %p above %p\)|士気で変わるダメージの$1倍率を$2加算（$5を超えた$4ごとに$3）|Meningkatkan pengali $1 untuk damage berbasis moral sebanyak $2 ($3 untuk setiap $4 di atas $5)|Aumenta el multiplicador de $1 del daño basado en la moral en $2 ($3 por cada $4 por encima del $5)
Increase %s modifier of evoke damage \(%s\) by %x|召喚ダメージ（$2）の$1倍率を$3加算|Meningkatkan pengali $1 untuk damage pemanggilan esper ($2) sebanyak $3|Aumenta el multiplicador de $1 del daño de evocación ($2) en $3
Increase damage of %k by \(%x\)|$1のダメージ倍率を$2加算|Meningkatkan pengali damage $1 sebanyak $2|Aumenta el multiplicador de daño de $1 en $2
Increase physical damage of skills by \(%x\)|スキルの物理ダメージ倍率を$1加算|Meningkatkan pengali damage fisik skill sebanyak $1|Aumenta el multiplicador de daño físico de las habilidades en $1
Increase magic damage of skills by \(%x\)|スキルの魔法ダメージ倍率を$1加算|Meningkatkan pengali damage magic skill sebanyak $1|Aumenta el multiplicador de daño mágico de las habilidades en $1
Increase power of the next normal attack \(\+%x, max \+%x\)|次の通常攻撃の威力アップ（+$1、最大+$2）|Meningkatkan kekuatan serangan normal berikutnya (+$1, maksimal +$2)|Aumenta la potencia del próximo ataque normal (+$1, máx. +$2)
Increase power of the next normal attack \(\+%x, max \+%x\) and increase damage taken by %p|次の通常攻撃の威力アップ（+$1、最大+$2）、受けるダメージを$3アップ|Meningkatkan kekuatan serangan normal berikutnya (+$1, maksimal +$2) dan damage yang diterima sebanyak $3|Aumenta la potencia del próximo ataque normal (+$1, máx. +$2) y el daño recibido un $3
\[Requirement: Set as party leader\]|［条件：パーティリーダーに設定］|[Syarat: dijadikan leader party]|[Requisito: ser líder del grupo]
Increase morale by %n for this team|味方チームの士気を$1アップ|Meningkatkan moral tim sendiri sebanyak $1|Aumenta la moral de este grupo en $1
Reduce morale by %n for this team|味方チームの士気を$1ダウン|Mengurangi moral tim sendiri sebanyak $1|Reduce la moral de este grupo en $1
No effect|効果なし|Tidak ada efek|Sin efecto
Grant a %n %s shield|$2バリア（$1）を付与|Memberikan barier $2 sebesar $1|Otorga una barrera de $1 de $2
Grant %c-cast %m|$2を1ターンに$1回使用可能|Dapat menggunakan $2 $1 kali dalam satu giliran|Permite usar $2 $1 veces por turno
Grant '%s \+%p' passive|パッシブ「$1+$2」を付与|Memberikan pasif "$1 +$2"|Otorga la pasiva «$1 +$2»
Grant '%s Damage \+%p' passive|パッシブ「$1ダメージ+$2」を付与|Memberikan pasif "Damage $1 +$2"|Otorga la pasiva «Daño de $1 +$2»
Grant '%e Resistance \+%p' passive|パッシブ「$1耐性+$2」を付与|Memberikan pasif "Resistansi $1 +$2"|Otorga la pasiva «Resistencia @1 +$2»
Grant %k|「$1」を付与|Memberikan $1|Otorga $1
Grant '%k' passive|パッシブ「$1」を付与|Memberikan pasif "$1"|Otorga la pasiva «$1»
Enable unit to equip two one-handed weapons|片手用武器を2つ装備可能|Memungkinkan penggunaan 2 senjata satu tangan|Permite equiparse con dos armas de una mano
%p chance to set %s to %n upon fatal damage, if %s was above %p|$4が$5を超えている時に致死ダメージを受けると、$1の確率で$2 $3で耐える|Peluang $1 untuk bertahan dengan $3 $2 ketika menerima damage fatal, jika $4 di atas $5|$1 de probabilidad de quedar con $3 de $2 al recibir daño letal si $4 supera el $5
%p chance to set %s to %p upon fatal damage, if %s was above %p|$4が$5を超えている時に致死ダメージを受けると、$1の確率で$2 $3で耐える|Peluang $1 untuk bertahan dengan $3 $2 ketika menerima damage fatal, jika $4 di atas $5|$1 de probabilidad de quedar con un $3 de $2 al recibir daño letal si $4 supera el $5
Auto-revive \(%p %s\)|リレイズ（$2 $1）|Hidup kembali otomatis ($1 $2)|Revive automáticamente ($1 de $2)
Revive %t from KO \(%p %s\)|$1：戦闘不能を回復（$3 $2）|Menghidupkan kembali $1 dari K.O. ($2 $3)|Revive a $1 del KO ($2 de $3)
Instant KO|即死|K.O. seketika|KO instantáneo
Instant KO ?\(%n ?%\)|即死（$1%）|K.O. seketika ($1%)|KO instantáneo ($1%)
Increase Accuracy by -%p|命中率を$1ダウン|Mengurangi akurasi sebanyak $1|Reduce la precisión un $1
Automatically restores HP using Potions in stock when damaged|ダメージを受けると、所持しているポーションで自動的にHPを回復|Memulihkan HP secara otomatis dengan Potion yang dimiliki saat menerima damage|Recupera VIT automáticamente con las pociones que tengas al recibir daño
Automatically cures status ailments using items in stock when inflicted|状態異常になると、所持しているアイテムで自動的に治療|Menyembuhkan status abnormal secara otomatis dengan item yang dimiliki saat terkena|Cura los estados alterados automáticamente con los objetos que tengas al sufrirlos
Instant KO to %r target|$1の対象を即死させる|K.O. seketika pada target jenis $1|KO instantáneo al objetivo si es de la raza $1
Increase (?:Esper summon|all summoning) damage by %p|召喚ダメージを$1アップ|Meningkatkan damage pemanggilan esper sebanyak $1|Aumenta el daño de evocación de espers un $1
Increase all stats gained from espers by %p|幻獣から得る全能力を$1アップ|Meningkatkan semua status dari esper sebanyak $1|Aumenta todos los atributos obtenidos de los espers un $1
Allow unit to summon any esper in party|パーティ内のどの幻獣でも召喚可能|Unit dapat memanggil esper mana pun di party|Permite a la unidad evocar cualquier esper del grupo
Remove all buffs and debuffs|すべての強化と弱体を解除|Menghapus semua buff dan debuff|Elimina todas las mejoras y perjuicios
Remove all buffs|すべての強化を解除|Menghapus semua buff|Elimina todas las mejoras
Remove all debuffs|すべての弱体を解除|Menghapus semua debuff|Elimina todos los perjuicios
Remove %s debuffs?|$1ダウンを解除|Menghapus debuff $1|Elimina las reducciones de $1
Remove %a debuffs?|$1ダウンを解除|Menghapus debuff $1|Elimina $1
Remove %s(?:,| and) %a debuffs?|$1ダウンと$2を解除|Menghapus debuff $1 dan $2|Elimina las reducciones de $1 y cura $2
Remove reductions to %s|$1ダウンを解除|Menghapus penurunan $1|Elimina las reducciones de $1
Remove buffs to %s|$1アップを解除|Menghapus buff $1|Elimina las mejoras de $1
Remove cover effects|かばう効果を解除|Menghapus efek melindungi teman|Elimina los efectos de cubrir
Reduce %s consumption by %p|消費$1を$2軽減|Mengurangi pemakaian $1 sebanyak $2|Reduce el consumo de $1 un $2
Gain %n-cast of innate %m(?: skills)?, and %k|自身の$2と「$3」を1ターンに$1回使用可能|Dapat menggunakan $2 bawaan serta $3 sebanyak $1 kali dalam satu giliran|Permite usar $2 innata $1 veces por turno, además de $3
Gain %n-cast of innate %m(?: skills)?|自身の$2を1ターンに$1回使用可能|Dapat menggunakan $2 bawaan $1 kali dalam satu giliran|Permite usar $2 innata $1 veces por turno
Gain %n-cast of %k|$2を1ターンに$1回使用可能|Dapat menggunakan $2 $1 kali dalam satu giliran|Permite usar $2 $1 veces por turno
Gain %n uses of %k|$2を$1回使用可能|Dapat menggunakan $2 sebanyak $1 kali|Otorga $1 usos de $2
Gain %c-cast %m|$2を1ターンに$1回使用可能|Dapat menggunakan $2 $1 kali dalam satu giliran|Permite usar $2 $1 veces por turno
Gain %k|「$1」を得る|Memperoleh $1|Obtiene $1
Unlock %k on turn %n \[%n turns CD\]|$2ターン目に$1が使用可能（再使用まで$3ターン）|Membuka $1 pada giliran ke-$2 (cooldown $3 giliran)|Desbloquea $1 en el turno $2 [tiempo de espera de $3 turnos]
Unlock %k on turn %n \[one turn CD\]|$2ターン目に$1が使用可能（再使用まで1ターン）|Membuka $1 pada giliran ke-$2 (cooldown 1 giliran)|Desbloquea $1 en el turno $2 [tiempo de espera de 1 turno]
Cast Death \(%p\) or deal physical damage \(%x \* %n = %x, %s\)|デス（$1）、または物理ダメージ（$2×$3＝$4、$5）|Menggunakan Death ($1) atau memberikan damage fisik ($2 × $3 = $4, $5)|Lanza Muerte ($1) o inflige daño físico ($2 × $3 = $4, $5)
Cast Death \(%p\) or deal physical damage \(%x, %s\)|デス（$1）、または物理ダメージ（$2、$3）|Menggunakan Death ($1) atau memberikan damage fisik ($2, $3)|Lanza Muerte ($1) o inflige daño físico ($2, $3)
Absorb %n damage \(%n per %p morale above %p\)|ダメージを$1吸収（士気$4を超えた$3ごとに$2）|Menyerap $1 damage ($2 untuk setiap $3 moral di atas $4)|Absorbe $1 de daño ($2 por cada $3 de moral por encima del $4)
Increase all stats gained from %k by %p|$1から得る全能力を$2アップ|Meningkatkan semua status dari $1 sebanyak $2|Aumenta todos los atributos obtenidos de $1 un $2
Increase physical damage dealt to broken enemies by %p|ブレイク中の敵への物理ダメージを$1アップ|Meningkatkan damage fisik terhadap musuh yang terkena BREAK sebanyak $1|Aumenta un $1 el daño físico contra enemigos en BREAK
Allow use of throwable items|投げるアイテムを使用可能|Dapat menggunakan item lempar|Permite usar objetos arrojadizos
Intercept unknown damage to allies, reducing damage by %p|味方をかばってダメージ（種類不明）を受ける（$1軽減）|Melindungi teman dari damage (jenis tidak diketahui), damage berkurang $1|Cubre a los aliados del daño (tipo desconocido), que se reduce un $1
Intercept unknown damage to allies for %n turns, reducing damage by %p|$1ターン、味方をかばってダメージ（種類不明）を受ける（$2軽減）|Melindungi teman dari damage (jenis tidak diketahui) selama $1 giliran, damage berkurang $2|Cubre a los aliados del daño (tipo desconocido) durante $1 turnos, que se reduce un $2
Intercept unknown damage to allies for one turn, reducing damage by %p|1ターン、味方をかばってダメージ（種類不明）を受ける（$1軽減）|Melindungi teman dari damage (jenis tidak diketahui) selama 1 giliran, damage berkurang $1|Cubre a los aliados del daño (tipo desconocido) durante 1 turno, que se reduce un $1
Intercept physical damage to allies for one turn, reducing damage by %p|1ターン、味方をかばって物理ダメージを受ける（$1軽減）|Melindungi teman dari damage fisik selama 1 giliran, damage berkurang $1|Cubre a los aliados del daño físico durante 1 turno y reduce el daño un $1
Intercept magical damage to allies for one turn, reducing damage by %p|1ターン、味方をかばって魔法ダメージを受ける（$1軽減）|Melindungi teman dari damage magic selama 1 giliran, damage berkurang $1|Cubre a los aliados del daño mágico durante 1 turno y reduce el daño un $1
%p chance to intercept magic attacks on an ally, reducing all damage by %p|$1の確率で味方1体への魔法攻撃をかばう（全ダメージを$2軽減）|Peluang $1 untuk melindungi satu teman dari serangan magic, semua damage berkurang $2|$1 de probabilidad de cubrir a un aliado de los ataques mágicos y reducir todo el daño un $2
%p chance to intercept attacks on an ally|$1の確率で味方1体への攻撃をかばう|Peluang $1 untuk melindungi satu teman dari serangan|$1 de probabilidad de cubrir a un aliado de los ataques
%p chance to intercept attacks on a female ally, reducing damage by %p|$1の確率で女性の味方1体への攻撃をかばう（$2軽減）|Peluang $1 untuk melindungi satu teman perempuan dari serangan, damage berkurang $2|$1 de probabilidad de cubrir a una aliada de los ataques y reducir el daño un $2
%p chance to intercept attacks on a female ally|$1の確率で女性の味方1体への攻撃をかばう|Peluang $1 untuk melindungi satu teman perempuan dari serangan|$1 de probabilidad de cubrir a una aliada de los ataques
Defend %t \(reducing all damage by %p\)|$1をかばう（全ダメージを$2軽減）|Melindungi $1 (semua damage berkurang $2)|Defiende a $1 (reduce todo el daño un $2)
Mirror positive status effects from %t on the party|$1の強化効果をパーティにも与える|Menyalin buff $1 ke party|Copia al grupo las mejoras de $1
Remove Mirage|分身を解除|Menghapus Mirage|Elimina Espejismo
Sing|歌う|Bernyanyi|Canta
%p chance to counter physical attacks with %k|物理攻撃を受けた時、$1の確率で「$2」で反撃|Peluang $1 untuk menyerang balik dengan $2 ketika menerima serangan fisik|$1 de probabilidad de contraatacar con $2 al recibir un ataque físico
%p chance to counter magic attacks with %k|魔法攻撃を受けた時、$1の確率で「$2」で反撃|Peluang $1 untuk menyerang balik dengan $2 ketika menerima serangan magic|$1 de probabilidad de contraatacar con $2 al recibir un ataque mágico
%p chance to counter physical attacks to the rest of the party with physical damage \(%x, %s\)|自分以外の味方が物理攻撃を受けた時、$1の確率で物理ダメージ（$2、$3）で反撃|Peluang $1 untuk menyerang balik dengan damage fisik ($2, $3) ketika teman lain menerima serangan fisik|$1 de probabilidad de contraatacar con daño físico ($2, $3) cuando el resto del grupo recibe un ataque físico
%p chance to restore %n \(\+%x, Heal\) %s|$1の確率で$4を$2回復（+$3、回復力）|Peluang $1 untuk memulihkan $2 $4 (+$3, Heal)|$1 de probabilidad de recuperar $2 (+$3, curación) de $4
Increase chain modifier cap \(%p\)|チェイン上限アップ（$1）|Meningkatkan batas chain ($1)|Aumenta el límite de cadena ($1)
Chance to ignore fatal damage \(%p\) when HP is above %p|HPが$2を超えている時、$1の確率で致死ダメージに耐える|Peluang $1 untuk bertahan dari damage fatal ketika HP di atas $2|Probabilidad de sobrevivir a daño letal ($1) si la VIT supera el $2
Increase all elements? resistance \(%p\)|全属性耐性アップ（$1）|Meningkatkan resistansi semua elemen ($1)|Aumenta la resistencia a todos los elementos ($1)
Increase all elemental resistances by %p|全属性耐性を$1アップ|Meningkatkan resistansi semua elemen sebanyak $1|Aumenta la resistencia a todos los elementos un $1
Remove reductions to all element resistances from all allies|味方全体：全属性耐性ダウンを解除|Menghapus penurunan resistansi semua elemen dari semua teman|Elimina las reducciones de resistencia a todos los elementos de todos los aliados
Remove reductions to all element resistances|全属性耐性ダウンを解除|Menghapus penurunan resistansi semua elemen|Elimina las reducciones de resistencia a todos los elementos
Increase physical and magic damage against %r \(%p\)|$1への物理・魔法ダメージアップ（$2）|Meningkatkan damage fisik dan magic terhadap jenis $1 ($2)|Aumenta el daño físico y mágico contra $1 ($2)
Increase equipment %s \(%p\) and magic accuracy \(%p\)|武具$1アップ（$2）、魔法命中率アップ（$3）|Meningkatkan $1 perlengkapan ($2) dan akurasi magic ($3)|Aumenta $1 del equipo ($2) y la precisión mágica ($3)
Increase %s modifier of %k by %x|$2の$1倍率を$3加算|Meningkatkan pengali $1 $2 sebanyak $3|Aumenta el multiplicador de $1 de $2 en $3
Increase %s modifier by %x \(%x per %p above %p\)|$1倍率を$2加算（$5を超えた$4ごとに$3）|Meningkatkan pengali $1 sebanyak $2 ($3 untuk setiap $4 di atas $5)|Aumenta el multiplicador de $1 en $2 ($3 por cada $4 por encima del $5)
During explorations, recover %n %s and %n %s every %n steps|探索中、$5歩ごとに$2を$1、$4を$3回復|Saat eksplorasi, memulihkan $1 $2 dan $3 $4 setiap $5 langkah|En las exploraciones, recupera $1 de $2 y $3 de $4 cada $5 pasos
Enable unit to also obtain gil when stealing|盗む時にギルも獲得|Juga memperoleh Gil ketika mencuri|Permite obtener también guiles al robar
Single-target healing items affect all allies|1体用の回復アイテムが味方全体に効く|Item pemulihan untuk satu target berlaku untuk semua teman|Los objetos curativos de un solo objetivo afectan a todos los aliados
Reduce %s consumed by songs by %p|歌の消費$1を$2軽減|Mengurangi pemakaian $1 untuk lagu sebanyak $2|Reduce $1 que consumen las canciones un $2
Choose %n targets and repeat for each:|対象を$1体選び、それぞれに次を行う：|Pilih $1 target dan ulangi untuk masing-masing:|Elige $1 objetivos y repite para cada uno:
Use %k, or %k, if used after %k|「$1」を使用（「$3」の後なら「$2」）|Menggunakan $1, atau $2 jika digunakan setelah $3|Usa $1, o $2 si se usa después de $3
Randomly use:|次のいずれかをランダムで使用：|Menggunakan salah satu secara acak:|Usa al azar:
In morale battles, instead:|士気バトルでは代わりに：|Di battle moral, sebagai gantinya:|En los combates con moral, en su lugar:
Replace normal attack with %k|通常攻撃が「$1」に変化|Mengganti serangan normal dengan $1|Sustituye el ataque normal por $1
Allows you to view info on an enemy|敵1体の情報を確認できる|Dapat melihat info satu musuh|Permite ver información de un enemigo
Increase %s modifier of skill effect types %n and %n by %x|スキル効果タイプ$2・$3の$1倍率を$4加算|Meningkatkan pengali $1 untuk efek skill tipe $2 dan $3 sebanyak $4|Aumenta el multiplicador de $1 de los efectos de habilidad de tipo $2 y $3 en $4
Intercept physical damage to allies, reducing damage by %p|味方をかばって物理ダメージを受ける（$1軽減）|Melindungi teman dari damage fisik, damage berkurang $1|Cubre a los aliados del daño físico y reduce el daño un $1
Intercept magical damage to allies, reducing damage by %p|味方をかばって魔法ダメージを受ける（$1軽減）|Melindungi teman dari damage magic, damage berkurang $1|Cubre a los aliados del daño mágico y reduce el daño un $1
Intercept physical damage to allies for %n turns, reducing damage by %p|$1ターン、味方をかばって物理ダメージを受ける（$2軽減）|Melindungi teman dari damage fisik selama $1 giliran, damage berkurang $2|Cubre a los aliados del daño físico durante $1 turnos y reduce el daño un $2
Intercept magical damage to allies for %n turns, reducing damage by %p|$1ターン、味方をかばって魔法ダメージを受ける（$2軽減）|Melindungi teman dari damage magic selama $1 giliran, damage berkurang $2|Cubre a los aliados del daño mágico durante $1 turnos y reduce el daño un $2
%p chance to intercept physical damage to allies for %n turns, reducing damage by %p|$2ターン、$1の確率で味方をかばって物理ダメージを受ける（$3軽減）|Peluang $1 untuk melindungi teman dari damage fisik selama $2 giliran, damage berkurang $3|$1 de probabilidad de cubrir a los aliados del daño físico durante $2 turnos y reducir el daño un $3
%p chance to intercept magical damage to allies for %n turns, reducing damage by %p|$2ターン、$1の確率で味方をかばって魔法ダメージを受ける（$3軽減）|Peluang $1 untuk melindungi teman dari damage magic selama $2 giliran, damage berkurang $3|$1 de probabilidad de cubrir a los aliados del daño mágico durante $2 turnos y reducir el daño un $3
%p chance to intercept physical damage to allies for one turn, reducing damage by %p|1ターン、$1の確率で味方をかばって物理ダメージを受ける（$2軽減）|Peluang $1 untuk melindungi teman dari damage fisik selama 1 giliran, damage berkurang $2|$1 de probabilidad de cubrir a los aliados del daño físico durante 1 turno y reducir el daño un $2
%p chance to intercept attacks on an ally, reducing damage by %p|$1の確率で味方1体への攻撃をかばう（$2軽減）|Peluang $1 untuk melindungi satu teman dari serangan, damage berkurang $2|$1 de probabilidad de cubrir a un aliado de los ataques y reducir el daño un $2
Increase chance of countering by %p|カウンターの発動確率を$1アップ|Meningkatkan peluang menyerang balik sebanyak $1|Aumenta la probabilidad de contraatacar un $1
%p chance to counter a physical attack with an attack \(%x, %s\)|物理攻撃を受けた時、$1の確率で反撃（$2、$3）|Peluang $1 untuk menyerang balik ($2, $3) ketika menerima serangan fisik|$1 de probabilidad de contraatacar ($2, $3) al recibir un ataque físico
%p chance to counter a magic attack with an attack \(%x, %s\)|魔法攻撃を受けた時、$1の確率で反撃（$2、$3）|Peluang $1 untuk menyerang balik ($2, $3) ketika menerima serangan magic|$1 de probabilidad de contraatacar ($2, $3) al recibir un ataque mágico
%p chance to counter a physical attack with %k|物理攻撃を受けた時、$1の確率で「$2」で反撃|Peluang $1 untuk menyerang balik dengan $2 ketika menerima serangan fisik|$1 de probabilidad de contraatacar con $2 al recibir un ataque físico
%p chance to counter a magic attack with %k|魔法攻撃を受けた時、$1の確率で「$2」で反撃|Peluang $1 untuk menyerang balik dengan $2 ketika menerima serangan magic|$1 de probabilidad de contraatacar con $2 al recibir un ataque mágico
Absorb %e (?:elemental attacks|damage)|$1攻撃を吸収|Menyerap damage $1|Absorbe el daño de $1
Reduce ability cooldown by %n|アビリティの再使用までを$1ターン短縮|Mengurangi cooldown ability sebanyak $1 giliran|Reduce el tiempo de espera de las habilidades en $1
Normal attacks hit %n times|通常攻撃が$1回ヒット|Serangan normal mengenai target $1 kali|Los ataques normales golpean $1 veces
Enable unit to use magic \(excluding blue magic\) twice in one turn|1ターンに魔法を2回使用可能（青魔法を除く）|Dapat menggunakan magic dua kali dalam satu giliran (kecuali magic biru)|Permite usar magia dos veces por turno (excepto magia azul)
During explorations, reduce chance of encounters by %p|探索中、エンカウント率を$1ダウン|Saat eksplorasi, mengurangi peluang bertemu musuh sebanyak $1|En las exploraciones, reduce la probabilidad de encuentros un $1
During explorations, recover %n %s every %n steps|探索中、$3歩ごとに$2を$1回復|Saat eksplorasi, memulihkan $1 $2 setiap $3 langkah|En las exploraciones, recupera $1 de $2 cada $3 pasos
Increase EXP gained by battles by %p|バトルで得る経験値を$1アップ|Meningkatkan EXP dari battle sebanyak $1|Aumenta la EXP obtenida en combate un $1
Increase gil obtained by %p|獲得ギルを$1アップ|Meningkatkan Gil yang diperoleh sebanyak $1|Aumenta los guiles obtenidos un $1
Increase drop rate of items by %p|アイテムのドロップ率を$1アップ|Meningkatkan peluang drop item sebanyak $1|Aumenta la probabilidad de obtener objetos un $1
Increase drop rate of rare items by %p|レアアイテムのドロップ率を$1アップ|Meningkatkan peluang drop item langka sebanyak $1|Aumenta la probabilidad de obtener objetos raros un $1
Increase drop rate of items by %p and rare items by %p|アイテムのドロップ率を$1、レアアイテムのドロップ率を$2アップ|Meningkatkan peluang drop item sebanyak $1 dan item langka sebanyak $2|Aumenta la probabilidad de obtener objetos un $1 y objetos raros un $2
Increase success rate of stealing by %p|盗む成功率を$1アップ|Meningkatkan peluang berhasil mencuri sebanyak $1|Aumenta la probabilidad de robar con éxito un $1
Increase healing power of items by %p|アイテムの回復量を$1アップ|Meningkatkan efek pemulihan item sebanyak $1|Aumenta el poder curativo de los objetos un $1
Steal item \(\+%p\)|アイテムを盗む（+$1）|Mencuri item (+$1)|Roba un objeto (+$1)
Steal item|アイテムを盗む|Mencuri item|Roba un objeto
Steal gil|ギルを盗む|Mencuri Gil|Roba guiles
Remove %t from fight|$1をバトルから離脱させる|Mengeluarkan $1 dari battle|Expulsa del combate a $1
Escape battle|バトルから逃げる|Melarikan diri dari battle|Huye del combate
Reflect %n spell\(s\)|魔法を$1回反射|Memantulkan $1 magic|Refleja $1 hechizos
Nullify next spell|次の魔法を無効化|Menihilkan magic berikutnya|Anula el próximo hechizo
Enable unit to cast %n black magic spells|1ターンに黒魔法を$1回使用可能|Dapat menggunakan magic hitam $1 kali dalam satu giliran|Permite lanzar magia negra $1 veces por turno
Enable unit to cast %n white magic spells|1ターンに白魔法を$1回使用可能|Dapat menggunakan magic putih $1 kali dalam satu giliran|Permite lanzar magia blanca $1 veces por turno
Enable unit to cast %n green magic spells|1ターンに緑魔法を$1回使用可能|Dapat menggunakan magic hijau $1 kali dalam satu giliran|Permite lanzar magia verde $1 veces por turno
Cost: %n %s|消費：$2 $1|Biaya: $1 $2|Coste: $1 de $2
Crafting fee: %n Gil|クラフト費用：$1ギル|Biaya pembuatan: $1 Gil|Coste de elaboración: $1 guiles
Crafting fee: Free(?: Gil)?|クラフト費用：無料|Biaya pembuatan: gratis|Coste de elaboración: gratis
Crafting fee: \? Gil|クラフト費用：不明|Biaya pembuatan: tidak diketahui|Coste de elaboración: desconocido
Recipe costs %n Gil|レシピの価格：$1ギル|Harga resep: $1 Gil|La receta cuesta $1 guiles
%n Gil|$1ギル|$1 Gil|$1 guiles
Cast %k|「$1」を使用|Menggunakan $1|Usa $1
Use %k|「$1」を使用|Menggunakan $1|Usa $1
%p: %k|$1：$2|$1: $2|$1: $2
`;

// in front of the sentence, up to the colon (or a [tag])
export const FRONT = String.raw`
At the start of a battle, on brave-shift or when revived|バトル開始時、ブレイブシフト時、蘇生時|Di awal battle, saat Brave Shift, atau setelah dihidupkan kembali|Al inicio del combate, al usar Brave Shift o al revivir
At the start of a battle or on brave-shift|バトル開始時、ブレイブシフト時|Di awal battle atau saat Brave Shift|Al inicio del combate o al usar Brave Shift
At the start of a battle or when revived|バトル開始時、蘇生時|Di awal battle atau setelah dihidupkan kembali|Al inicio del combate o al revivir
At the start of a battle|バトル開始時|Di awal battle|Al inicio del combate
At the start of your turn|自分のターン開始時|Di awal giliran sendiri|Al inicio de tu turno
At the start of the turn if %k is alive|$1が生存している場合、ターン開始時|Di awal giliran jika $1 masih hidup|Al inicio del turno si $1 sigue con vida
On brave-shift|ブレイブシフト時|Saat Brave Shift|Al usar Brave Shift
When revived|蘇生時|Setelah dihidupkan kembali|Al revivir
Next turn|次のターン|Giliran berikutnya|El próximo turno
After %n turns|$1ターン後|Setelah $1 giliran|Tras $1 turnos
When morale is above %p \(%n uses? per battle\)|士気が$1を超えている時（1バトルに$2回）|Ketika moral di atas $1 ($2 kali per battle)|Cuando la moral supera el $1 ($2 usos por combate)
When morale is above %p|士気が$1を超えている時|Ketika moral di atas $1|Cuando la moral supera el $1
When morale is below %p \(%n uses? per battle\)|士気が$1を下回っている時（1バトルに$2回）|Ketika moral di bawah $1 ($2 kali per battle)|Cuando la moral está por debajo del $1 ($2 usos por combate)
When morale is below %p|士気が$1を下回っている時|Ketika moral di bawah $1|Cuando la moral está por debajo del $1
Apply battlefield effect to %t for %n turns when summoning %k|$3を召喚した時、フィールド効果（$1、$2ターン）|Ketika memanggil $3, efek medan battle pada $1 selama $2 giliran|Al evocar a $3, aplica un efecto de campo a $1 durante $2 turnos
Apply battlefield effect to %t for %n turns|フィールド効果（$1、$2ターン）|Efek medan battle pada $1 selama $2 giliran|Aplica un efecto de campo a $1 durante $2 turnos
\[FFBE\]|［FFBE］|[FFBE]|[FFBE]
\[%e units\]|［$1ユニット］|[Unit $1]|[Unidades de $1]
\[%k units\]|［「$1」ユニット］|[Unit $1]|[Unidades $1]
\[Debuffer\]|［デバッファー］|[Debuffer]|[Debilitador]
\[Buffer\]|［バッファー］|[Buffer]|[Potenciador]
\[Magic Attacker\]|［魔法アタッカー］|[Attacker Magic]|[Atacante mágico]
\[Physical Attacker\]|［物理アタッカー］|[Attacker Fisik]|[Atacante físico]
\[Physical Tank\]|［物理タンク］|[Tank Fisik]|[Tanque físico]
\[Magic Tank\]|［魔法タンク］|[Tank Magic]|[Tanque mágico]
\[%k\]|［$1］|[$1]|[$1]
`;

// behind the sentence, taken off one at a time. c: a condition, d: how long, o: a note, t: the target
export const BACK = String.raw`
c| when armed with a single weapon \(and no shield\)|武器1つ装備時（盾なし）|ketika hanya 1 senjata digunakan (tanpa perisai)|al llevar una sola arma (sin escudo)
c| when armed with a single one-handed weapon \(and no shield\)|片手用武器1つ装備時（盾なし）|ketika hanya 1 senjata satu tangan digunakan (tanpa perisai)|al llevar una sola arma de una mano (sin escudo)
c| when armed with a single two-handed weapon|両手用武器1つ装備時|ketika 1 senjata dua tangan digunakan|al llevar una sola arma de dos manos
c| when armed with a single weapon|武器1つ装備時|ketika hanya 1 senjata digunakan|al llevar una sola arma
c| when armed with two weapons|武器2つ装備時|ketika 2 senjata digunakan|al llevar dos armas
c| when using two one-handed weapons|片手用武器2つ装備時|ketika 2 senjata satu tangan digunakan|al llevar dos armas de una mano
c| when armed with a single %w|$1を1つだけ装備時|ketika hanya 1 $1 digunakan|al llevar una sola arma ($1)
c| when single wielding any weapon with or without shield|武器1つ装備時（盾の有無を問わない）|ketika hanya 1 senjata digunakan (dengan atau tanpa perisai)|al llevar una sola arma (con o sin escudo)
c| when single wielding any weapon|武器1つ装備時|ketika hanya 1 senjata digunakan|al llevar una sola arma
c| when dual wielding|二刀流時|ketika 2 senjata digunakan|al llevar dos armas
c| when unarmed|素手の時|ketika tanpa senjata|sin armas equipadas
c| when equipped with an? %w|$1装備時|ketika $1 digunakan|al llevar $1
c| when equipped with an? %e %w|$1の$2装備時|ketika $2 berelemen $1 digunakan|al llevar $2 de $1
c| when %s drops below %p|$1が$2を下回った時|ketika $1 turun di bawah $2|cuando $1 cae por debajo del $2
d| next turn|次のターンに発動|pada giliran berikutnya|el próximo turno
d| for %n turns?|$1ターン|selama $1 giliran|durante $1 turnos
d| for one turn|1ターン|selama 1 giliran|durante 1 turno
d| for this fight|このバトル中|selama battle ini|durante este combate
d| for this turn only|このターンのみ|hanya pada giliran ini|solo durante este turno
d| for the next skill|次のスキルのみ|untuk skill berikutnya|para la próxima habilidad
d| during battle|バトル中|selama battle|durante el combate
d| while singing|歌っている間|selama bernyanyi|mientras canta
d| after a one turn timed delay|1ターン後に発動|aktif setelah 1 giliran|con efecto retardado de 1 turno
d| after a %n turns? timed delay|$1ターン後に発動|aktif setelah $1 giliran|con efecto retardado de $1 turnos
d| after a one turn jump delay|ジャンプ、1ターン後に着地|mendarat 1 giliran setelah melompat|tras un salto de 1 turno
d| after a %n turns? jump delay|ジャンプ、$1ターン後に着地|mendarat $1 giliran setelah melompat|tras un salto de $1 turnos
d| after a one turn delay|1ターン後|setelah 1 giliran|tras 1 turno
d| after a %n turns? delay|$1ターン後|setelah $1 giliran|tras $1 turnos
d| at the start of your turn|自分のターン開始時|di awal giliran sendiri|al inicio de tu turno
d| at the start of a battle, on brave-shift or when revived|バトル開始時、ブレイブシフト時、蘇生時|di awal battle, saat Brave Shift, atau setelah dihidupkan kembali|al inicio del combate, al usar Brave Shift o al revivir
d| at the start of a battle or when revived|バトル開始時、蘇生時|di awal battle atau setelah dihidupkan kembali|al inicio del combate o al revivir
d| at the start of a battle|バトル開始時|di awal battle|al inicio del combate
d| per turn|毎ターン|setiap giliran|cada turno
d| at the beginning of the turn|ターン開始時|di awal giliran|al inicio del turno
o| \(can not be removed\)|解除不可|tidak dapat dihapus|no se puede eliminar
o| \(ignore cover\)|かばう無視|mengabaikan cover|ignora la cobertura
o| \(ignore reflect\)|リフレク無視|mengabaikan reflect|ignora Espejo
o| \(ignores death resist\)|即死耐性無視|mengabaikan resistansi death|ignora la resistencia a muerte
o| \[Ignore parameter limit\]|能力上限を無視|mengabaikan batas parameter|ignora el límite de parámetros
o| with bonus BREAK damage|ブレイクダメージボーナス|bonus damage BREAK|con daño de BREAK adicional
o| \(%n uses?\)|$1回|$1 kali|$1 usos
o| \(max %n times?\)|最大$1回|maksimal $1 kali|máx. $1 veces
o| \(max %n / turn\)|1ターンに最大$1回|maksimal $1 kali per giliran|máx. $1 por turno
o| \(max %nx\)|最大$1回|maksimal $1 kali|máx. $1 veces
o| \(%p chance to miss\)|$1の確率で外れる|peluang meleset $1|$1 de probabilidad de fallar
o| \(%p\)|$1|$1|$1
o| \(Not stackable\)|重複不可|tidak dapat ditumpuk|no acumulable
t| (?:to|on|for|from) %t|$1|$1|$1
`;
