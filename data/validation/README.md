# Georgia Tech — Validation

50 subjek, 2 citra/subjek, total 100 citra.

Sumber: Georgia Tech Face Database, Ara V. Nefian.
https://www.anefian.com/research/face_reco.htm

Setiap folder s01 ... s50 merupakan satu label subjek; nama citra asli dipertahankan.
Seluruh JPG disalin persis tanpa resize, perubahan warna, atau penyuntingan.
Citra sumber memiliki ukuran berbeda. Program perlu melakukan preprocessing secara konsisten.
Mean face dan basis eigenfaces hanya dihitung dari train. Validation/test tidak boleh
ikut membentuk model. Pemilihan k menggunakan validation; test untuk evaluasi akhir.

Gunakan untuk pengujian awal dan pemilihan parameter; jangan tambahkan ke training.
