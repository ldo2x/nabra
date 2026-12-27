# مصادر الأصوات

كل التسجيلات حقيقية، من ويكيميديا كومنز وأرشيف الإنترنت، ورخصها ملكية عامة أو CC0 أو CC BY حسب الجدول. قصصناها وحوّلناها إلى MP3، والتعديل على كل ملف مكتوب جنبه.

| الملف في الموقع | الأصل | صاحب التسجيل | الرخصة | التعديل |
|---|---|---|---|---|
| `explosion.mp3` | https://commons.wikimedia.org/wiki/File:Explosion-LS100155.ogg | Fg2 (تسجيل في مهرجان توشوغو، نيكو) | ملكية عامة | تحويل ورفع المستوى |
| `gunshot.mp3` | https://commons.wikimedia.org/wiki/File:Review_of_Ruger_10-22_semi-automatic_rifle.ogv | Pondguru Outdoors (صوت طلقة من فيديو مراجعة بندقية، تسجيل ميداني) | CC BY 3.0 (https://creativecommons.org/licenses/by/3.0) | قصصنا طلقة واحدة (٠٫٦ ثانية) وحوّلناها إلى MP3 |
| `scream.mp3` | https://commons.wikimedia.org/wiki/File:Nick121087_-_Demonic_Woman_Scream_(cc0)_(freesound).mp3 | nick121087 (Freesound) | CC0 | أول ٢٫٦ ثانية. التسجيل الأصلي معالج قليلًا حسب وصف صاحبه |
| `before.mp3` و`after.mp3` (الكلام) | https://archive.org/details/efadah.com-ahmedalarifiefadah.compodcastep01 | ahmed alarifi (efadah.com)، الحلقة الأولى من بودكاست إفادة | CC BY 2.5 (https://creativecommons.org/licenses/by/2.5/) | قصصنا ٩ ثواني، وعدّلنا المستوى، وخلطناها مع الكيبورد والمكيف، و«بعد» مرّت على نبرة. صاحب التسجيل ما له علاقة بنبرة |
| `cmp-raw.mp3` و`cmp-nabra.mp3` و`cmp-rnnoise.mp3` و`cmp-deepfilter.mp3` | نفس مصادر `before.mp3`: الكلام والكيبورد والمكيف | نفسهم | نفسها | نفس المقطع، مرّ على نبرة (قالب «طبيعي» وعزل ٧٠) وعلى RNNoise وDeepFilterNet3 كاملين، ثم تساوى علو الكلام |
| `before.mp3` و`after.mp3` (الكيبورد) | https://commons.wikimedia.org/wiki/File:Typing_-_Model_M_1986.ogg | Raymangold22 | CC0 | مخلوط مع الكلام |
| `before.mp3` و`after.mp3` (المكيف) | https://commons.wikimedia.org/wiki/File:Resident_air-conditioned_out_door_unit.ogg | Ranch9613 | CC0 | مخلوط مع الكلام |

## كيف صُنع المقطع قبل وبعد

مزجنا الكلام مع صوت الكيبورد والمكيف في ملف واحد بمعدّل ٤٨ ألف هرتز، وهذا هو «قبل». ثم مررناه على محرك نبرة الحقيقي:

```
nabra-engine process in.wav out.wav --preset podcast --level 0
```

والناتج هو «بعد»، من النسخة 0.1.0-beta.11. عدّلنا مستوى «بعد» ليطابق مستوى الكلام في «قبل»، وما غيّرنا شي ثاني.

الخط Beiruti تحت رخصة SIL OFL، ونصها في `app/fonts/OFL.txt`.
