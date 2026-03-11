import { DutyReport } from '../types';

export const initialDutyReports: Omit<DutyReport, 'id'>[] = [
  {
    date: '2026-03-01',
    doctor: 'Phạm Viết Thắng',
    nurses: 'Quý- Nhung',
    stats: { old: '60', in: '02', out: '00', transferDept: '00', transferHosp: '01', remaining: '61' },
    transferPatients: [
      { id: '1', name: 'LÊ THỊ VINH', age: '88', room: '838', diagnosis: 'Suy tim/ rung nhĩ/ phù ngoại vi do suy van tĩnh mạch/ THA/ Suy vỏ thượng thận do thuốc', transferTo: 'Bệnh viện Hữu Nghị Đa Khoa Nghệ An' }
    ],
    progressPatients: [
      { id: '1', name: 'TRẦN THỊ XUÂN', room: '859', events: [{ id: '1', time: '11h50', description: 'sốt 38 độ, sốt rét run. Xử trí: KS Medivernol 1g x 01 lọ, Paracetamol sủi 500mg x 01 viên, Wosulin 30/70 TDD theo y lệnh' }] }
    ],
    newPatients: [
      { id: '1', name: 'VÕ THỊ MẠO', age: '78', room: '851', diagnosis: 'Theo dõi nhiễm khuẩn huyết/ Đợt cấp COPD/ Tăng huyết áp/ Rung nhĩ mạn tính' },
      { id: '2', name: 'TÔ THỊ HUỆ', age: '78', room: '851', diagnosis: 'Tăng huyết áp/ Chóng mặt kịch phát lành tính' }
    ],
    otherIssues: 'An ninh trật tự ổn định, tài sản khoa phòng đầy đủ',
    signature: 'Phạm Viết Thắng',
    createdAt: '2026-03-01T23:59:59Z'
  },
  {
    date: '2026-03-02',
    doctor: 'BS Vỹ',
    nurses: 'Ánh-Trinh',
    stats: { old: '61', in: '13', out: '5', transferDept: '1', transferHosp: '0', remaining: '68' },
    transferPatients: [
      { id: '1', name: 'ĐỖ HỮU QUANG', age: '62', room: '', diagnosis: 'Đái tháo đường - Đợt cấp viêm tuỵ mạn - Viêm dạ dày, trào ngược dạ dày thực quản', transferTo: 'khoa nội tiết' }
    ],
    progressPatients: [
      { id: '1', name: 'HOÀNG THỊ NAM', room: '', events: [{ id: '1', time: '0h30p', description: 'bệnh nhân sốt 39 độ C, không rét run --> para truyền. Sáng nay: 37.5 độ C' }] },
      { id: '2', name: 'TRẦN THỊ XUÂN', room: '', events: [{ id: '1', time: '0h30p', description: 'bệnh nhân sốt 38.3 độ C, không rét run --> para sủi. Sáng nay: không sốt' }] }
    ],
    newPatients: [
      { id: '1', name: 'HỒ BA', age: '81', room: '', diagnosis: 'TD Suy tim/Stent mạch vành cũ/Đái tháo đường typ 2/TD Suy thận' },
      { id: '2', name: 'TRẦN VĂN THỌ', age: '68', room: '', diagnosis: 'TD viêm dạ dày cấp/ Trào ngược dạ dày thực quản' },
      { id: '3', name: 'PHAN THỊ KIM', age: '67', room: '', diagnosis: 'Rối loạn nhịp tim, suy nhược' },
      { id: '4', name: 'HOÀNG THỊ NAM', age: '16', room: '', diagnosis: 'Sốt CRNN' },
      { id: '5', name: 'VÕ THỊ MAI', age: '73', room: '', diagnosis: 'Bệnh chính: đau lưng / đau thần kinh toạ 2 bên. Bệnh kèm: THA/ Trào ngược dạ dày thực quản' },
      { id: '6', name: 'CAO HOÀNG ĐÔNG', age: '27', room: '', diagnosis: 'TD xuất huyết tiêu hoá dưới/ Thiếu máu hồng cầu nhỏ nhược sắc mức độ trung bình' },
      { id: '7', name: 'PHAN QUỐC NAM', age: '44', room: '', diagnosis: 'Viêm dạ dày cấp/ Viêm gan/Cảnh giác hội chứng cai' },
      { id: '8', name: 'TĂNG VĂN HÓA', age: '30', room: '', diagnosis: 'Bệnh chính: đau đầu chưa rõ nguyên nhân. Bệnh kèm: Động kinh/ theo dõi viêm xoang' },
      { id: '9', name: 'NGÔ THỊ HẢI', age: '76', room: '', diagnosis: 'Nhồi máu não, đái tháo đường type 2, tăng huyết áp, rối loạn lipid máu, rối loạn tiền đình' },
      { id: '10', name: 'CAO THỊ THÀNH', age: '60', room: '', diagnosis: 'Tăng huyết áp/Loạn nhịp tim khác' },
      { id: '11', name: 'NGUYỄN THỊ HƯƠNG', age: '38', room: '', diagnosis: 'Xuất huyết tiêu hoá thấp nghi do trĩ/ Viêm dạ dày/Viêm đại tràng' },
      { id: '12', name: 'ĐOÀN LONG DUY', age: '38', room: '', diagnosis: 'Cúm B' },
      { id: '13', name: 'HOÀNG NGỌC HÀ', age: '18', room: '', diagnosis: 'Viêm mũi xoang cấp, rối loạn lo âu, cường giáp' }
    ],
    otherIssues: 'An ninh trật tự ổn định, tài sản khoa phòng đầy đủ',
    signature: 'BS Vỹ',
    createdAt: '2026-03-02T23:59:59Z'
  },
  {
    date: '2026-03-03',
    doctor: 'NGHĨA',
    nurses: 'NGỌC - VI',
    stats: { old: '68', in: '9', out: '13', transferDept: '0', transferHosp: '01', remaining: '63' },
    transferPatients: [
      { id: '1', name: 'NGÔ THỊ HẢI', age: '76', room: '838', diagnosis: 'Nhồi máu não, đái tháo đường type 2. THA, rối loạn lipid máu, rối loạn tiền đình', transferTo: 'BV hữu nghị đa khoa nghệ an' }
    ],
    progressPatients: [
      { id: '1', name: 'NGUYỄN THỊ VINH', room: '850', events: [{ id: '1', time: '16H:48', description: 'Bệnh nhân sau khi tiêm No spa bị nổi mẩn ngửa vùng cẳng tay trái (vùng tiêm), Không tức ngực, không khó thở, Không đau bụng, không buồn nôn, không nôn, M 90; HA 115/70 mmHg, SpO2 98% ------> hadumedrol 10mg/1ml 1 ống tiêm bắp, Ngừng No-spa. Ngừng Ringer Lactat' }] },
      { id: '2', name: 'BỒN THỊ NỈNH', room: '850', events: [{ id: '1', time: '22H08', description: 'Đau quặn bụng quanh rốn kèm buồn nôn và nôn. Khám thấy bụng mềm, phản ứng thành bụng (-) ---> G5%500 ml truyền 30g/p, elitan 10mg/2ml 1 ống TMC, No-Spa 40mg/2ml 1 ống tiêm bắp , Seduxen 5mg 1 viên uống' }] }
    ],
    newPatients: [
      { id: '1', name: 'LÊ ĐĂNG HUỀ', age: '86', room: '838', diagnosis: 'SUY THẬN MẠN - SUY TIM - RUNG NHĨ MẠN- LLM' },
      { id: '2', name: 'LÊ THỊ TOẠN', age: '76', room: '838', diagnosis: 'THA - VIÊM PHẾ QUẢN - ĐTĐ TYPE II- RLTD' },
      { id: '3', name: 'NGUYỄN THỊ NGỌC', age: '53', room: '838', diagnosis: 'VIÊM PHẾ QUẢN CẤP - SUY TIM - RUNG NHĨ - THAY VAN HAI LÁ CƠ HỌC' },
      { id: '4', name: 'PHAN THỊ CHUNG', age: '36', room: '859', diagnosis: 'TD NHIỄM KHUẨN HỆ TIẾT NIỆU' },
      { id: '5', name: 'ĐINH HỮU TRUNG', age: '74', room: '837', diagnosis: 'THA /K PHỔI ĐÃ XẠ TRỊ 27 LẦN' },
      { id: '6', name: 'NGÔ ĐẶNG SƠN', age: '62', room: '851', diagnosis: 'VIÊM DẠ DÀY - GERD - THA - ĐTĐ - LAO PHỔI CŨ' },
      { id: '7', name: 'NGUYỄN THỊ VINH', age: '31', room: '850', diagnosis: 'ĐAU BỤNG CRNN / TD VIÊM DẠ DÀY RUỘT / THAI 33W4D' },
      { id: '8', name: 'BỒN THỊ NỈNH', age: '26', room: '850', diagnosis: 'TD VIÊM LOÉT DẠ DÀY / GERD' },
      { id: '9', name: 'NGUYỄN THỊ VINH', age: '56', room: '838', diagnosis: 'THA - HẠ KALI MÁU' }
    ],
    otherIssues: 'An ninh trật tự ổn định, tài sản khoa phòng đầy đủ',
    signature: 'NGHĨA',
    createdAt: '2026-03-03T23:59:59Z'
  },
  {
    date: '2026-03-04',
    doctor: 'Nguyễn Thị Ngà',
    nurses: 'Hoàng Thị Nhung - Phan Thị Thương',
    stats: { old: '63', in: '27', out: '11', transferDept: '0', transferHosp: '1', remaining: '77' },
    transferPatients: [
      { id: '1', name: 'Trương Thế Quyền', age: '35', room: '851', diagnosis: 'Bệnh viện HNĐK Nghệ An', transferTo: 'Bệnh viện HNĐK Nghệ An' }
    ],
    progressPatients: [],
    newPatients: [
      { id: '1', name: 'Trần Văn Kiên', age: '69', room: '851', diagnosis: 'Viêm dạ dày ruột cấp/TD Suy thượng thận cấp/ĐTĐ/THA/Hen phế quản/ Gút' },
      { id: '2', name: 'Phan Văn Thục', age: '55', room: '853', diagnosis: 'Tràn dịch màng phổi 2 bên, suy tim sung huyết, rung nhĩ đáp ứng thất nhanh, thiếu máu thiếu sắt, rối loạn lo âu/Viêm gan mạn do rượu' },
      { id: '3', name: 'Nguyễn Thị Thanh', age: '63', room: '856', diagnosis: 'TD trào ngược dạ dày thực quản/ Viêm phế quản/ Viêm xoang' },
      { id: '4', name: 'Phạm Trung Thu', age: '83', room: '858', diagnosis: 'Viêm đa khớp/ theo dõi gout cấp. Chẩn đoán bệnh kèm:rối loạn tiền đình/ THA/ phù crnn theo dõi suy van tĩnh mạch 2 bên' },
      { id: '5', name: 'Nguyễn Văn Trường', age: '63', room: '855', diagnosis: 'Đau bụng chưa rõ nguyên nhân/TD viêm dạ dày cấp/ K đại tràng đã phẫu thuật' },
      { id: '6', name: 'Nguyễn Thị Hương', age: '67', room: '860', diagnosis: 'Chóng mặt CRNN/Đau đầu/TD GERD/Thoái hoá cột sống cổ/Hội chứng cánh tay cổ/TD hẹp mạch cảnh/TD suy giáp' },
      { id: '7', name: 'Hồ Xuân Sỹ', age: '55', room: '837', diagnosis: 'U phổi trái' },
      { id: '8', name: 'Phan Văn Nhật', age: '74', room: '855', diagnosis: 'Viêm dạ dày/Trào ngược dạ dày thực quản/Stent mạch vành/RLLP/U xơ tiền liệt tuyến/Táo bón/Đau dây thần kinh ngoại biên' },
      { id: '9', name: 'Nguyễn Thị Chuyên', age: '71', room: '860', diagnosis: 'Đau đầu/Chóng mặt CRNN/TD thoái hoá khớp gối/GERD' },
      { id: '10', name: 'Phan Viết Đông', age: '49', room: '858', diagnosis: 'Xơ gan do HCV + Rượu/Thiếu máu nặng hồng cầu con to' },
      { id: '11', name: 'Lương Văn Hành', age: '31', room: '858', diagnosis: 'TD Hội chứng thận hư tái phát/GERD' },
      { id: '12', name: 'Lê Bá Nhưng', age: '85', room: '863', diagnosis: 'Tổn thương phổi phải chưa rõ bản chất-TD Giãn phế quản/ Suy tim EF giảm/ Phì đại tiền liệt tuyến/giảm 3 dòng tế bào máu' },
      { id: '13', name: 'Đào Minh Phú', age: '49', room: '837', diagnosis: 'Tăng huyết áp/Đái tháo đường typ 2 mới phát hiện/Rối loạn lipid máu/ Viêm gan/Gãy xương sườn do tai nạn sinh hoạt' },
      { id: '14', name: 'Phan Thị Hiếu', age: '61', room: '856', diagnosis: 'Xơ gan do HBV' },
      { id: '15', name: 'Nguyễn Đức Dương', age: '57', room: '858', diagnosis: 'Rối loạn tiền đình/ Thoái hoá cột sống cổ/ bệnh lý mạch vành mạn/ rối loạn lipid máu' },
      { id: '16', name: 'Hồ Thị Hương', age: '74', room: '836', diagnosis: 'Tăng huyết áp/Suy vỏ thượng thận do thuốc/Vết thương phần mềm do TNSH/COPD' },
      { id: '17', name: 'Nguyễn Thị Hoa', age: '30', room: '856', diagnosis: 'Đợt cấp hen phế quản/ GERD' },
      { id: '18', name: 'Đinh Thị Hường', age: '60', room: '859', diagnosis: 'Nhồi máu não ổ khuyết /Viêm xoang' },
      { id: '19', name: 'Nguyễn Văn Nông', age: '57', room: '837', diagnosis: 'Suy vỏ thượng thận/TD Suy tim/Viêm gan rượu/lao phổi cũ' },
      { id: '20', name: 'Lê Thị Huệ', age: '69', room: '850', diagnosis: 'Viêm phế quản/Viêm gan cấp/Thoái hoá khớp gối/Đau ngực không điển hình/TD Rối loạn nhịp/THA' },
      { id: '21', name: 'Đoàn Thị Nguyệt', age: '78', room: '862', diagnosis: 'Tăng huyết áp, trào ngược dạ dày thực quản, rối loạn lipid máu' },
      { id: '22', name: 'Nguyễn Thị Thảo', age: '78', room: '838', diagnosis: 'Trào ngược dạ dày thực quản, tăng huyết áp, giãn tĩnh mạch chi dưới.' },
      { id: '23', name: 'Phan Thị Trang', age: '30', room: '837', diagnosis: 'Viêm gan CRNN. Bệnh kèm: Mày đay mạn/ Viêm dạ dày' },
      { id: '24', name: 'Trần Văn Ốn', age: '80', room: '837', diagnosis: 'Chóng mặt kịch phát lành tính/Nhịp chậm xoang/Stent mạch vành/THA/ RLLP máu/GERD' },
      { id: '25', name: 'Hoàng Thị Nga', age: '49', room: '859', diagnosis: 'Rối loạn thần kinh thực vật/GERD/ Mất ngủ' },
      { id: '26', name: 'Nguyễn Văn Hồng', age: '58', room: '862', diagnosis: 'Chóng mặt kịch phát lành tính/Viêm dạ dày/Rối loạn lipid máu' }
    ],
    otherIssues: 'An ninh trật tự ổn định, tài sản khoa phòng đầy đủ',
    signature: 'Nguyễn Thị Ngà',
    createdAt: '2026-03-04T23:59:59Z'
  },
  {
    date: '2026-03-05',
    doctor: 'BS HOA HỒNG',
    nurses: 'DUYÊN-GIANG',
    stats: { old: '77', in: '16', out: '6', transferDept: '2', transferHosp: '0', remaining: '85' },
    transferPatients: [],
    progressPatients: [
      { id: '3', name: 'LÊ THỊ ĐIỂM', room: '856', events: [{ id: '1', time: '', description: 'Bệnh nhân đau đầu nhẹ, huyết áp 220/120. Xử trí: Nicardipine x 1 ống pha BTĐ' }] }
    ],
    newPatients: [
      { id: '1', name: 'NGUYỄN THỊ THÀNH', age: '64', room: '838', diagnosis: 'Bệnh phổi tắc nghẽn mạn tính ổn định, đau ngực khác' },
      { id: '2', name: 'LÊ THỊ PHƯƠNG', age: '51', room: '836', diagnosis: 'TD Viêm đại tràng/Viêm dạ dày/K buồng trứng trái đã phẫu thuật' },
      { id: '3', name: 'HỒ SỸ HƯỚC', age: '81', room: '862', diagnosis: 'Chóng mặt CRNN/TD hẹp mạch cảnh/TD suy giáp/Tăng huyết áp/Cơn đau thắt ngực' },
      { id: '4', name: 'ĐẶNG VĂN TRÂN', age: '70', room: '862', diagnosis: 'TD COPD/ Tăng huyết áp/ Tăng men gan' },
      { id: '5', name: 'ĐINH THỊ TÁM', age: '55', room: '860', diagnosis: 'Rối loạn chức năng tiền đình. Bệnh kèm theo , thoái hoá đa xương khớp , rối loạn chuyển hoá lipits máu' },
      { id: '6', name: 'LÊ THỊ ĐIỂM', age: '82', room: '856', diagnosis: 'Chấn thương cột sống thắt lưng do tai nạn sinh hoạt/ Thoái hoá khớp háng 2 bên/ Tăng huyết áp/ Đái tháo đường/ Stent mạch vành' },
      { id: '7', name: 'NGUYỄN HỒNG THANH', age: '60', room: '853', diagnosis: 'Suy tim, viêm phế quản, trào ngược dạ dày thực quản' },
      { id: '8', name: 'HOÀNG THỊ MỸ QUYÊN', age: '22', room: '850', diagnosis: 'Viêm dạ dày ruột cấp' },
      { id: '9', name: 'HOÀNG THỊ HIÊN', age: '81', room: '836', diagnosis: 'Tăng huyết áp/TD Đau đâuf migraine/ Mổ thoát vị đĩa đệm cũ' },
      { id: '10', name: 'TRẦN VĂN MINH', age: '57', room: '863', diagnosis: 'Đau lưng kèm đau dây thần kinh toạ/ Thoát vị đĩa đệm cột sống thắt lưng/ Thoái hoá cột sống thắt lưng/GERD' },
      { id: '11', name: 'NGUYỄN THỊ LỤC', age: '90', room: '856', diagnosis: 'TD viêm phổi - Trào ngược dạ dày thực quản' },
      { id: '12', name: 'HỒ THỊ NAM', age: '57', room: '860', diagnosis: 'TD viêm gan cấp chưa rõ nguyên nhân/ thiếu máu hồng cầu nhỏ nhược sắc mức độ nhẹ' },
      { id: '13', name: 'ĐẶNG VĂN HỒNG', age: '80', room: '857', diagnosis: 'Nhồi máu não, tăng huyết áp, rối loạn tiền đình, hội chứng cánh tay cổ, đái tháo đường type 2, tăng sản tiền liệt tuyến' },
      { id: '14', name: 'BẠCH THỊ LIÊN', age: '67', room: '838', diagnosis: 'Loét dạ dày-Loét nông tá tràng/Thoái hoá khớp' },
      { id: '15', name: 'NGUYỄN VĂN THIÊN', age: '58', room: '', diagnosis: 'Loét hành tá tràng forrest III.Sỏi thận/ Rối loạn tiền đình/ Nhịp chậm xoang/ TD thoái hoá cột sống cổ' },
      { id: '16', name: 'HOÀNG KHẮC LIỆU', age: '59', room: '851', diagnosis: 'Áp xe phổi - K phổi đã hoá, xạ trị - Đái tháo đường type 2' }
    ],
    otherIssues: 'An ninh trật tự ổn định, tài sản khoa phòng đầy đủ',
    signature: 'BS HOA HỒNG',
    createdAt: '2026-03-05T23:59:59Z'
  },
  {
    date: '2026-03-06',
    doctor: 'Huyền',
    nurses: 'Lê Phương + Phúc',
    stats: { old: '85', in: '12', out: '19', transferDept: '2', transferHosp: '0', remaining: '76' },
    transferPatients: [
      { id: '1', name: 'TRẦN THỊ XUÂN', age: '68', room: '', diagnosis: 'Đái tháo đường type 2/ nhiễm khuẩn tiết niệu. Hội chẩn thống nhất chuyển khoa nội tiết điều trị tiếp', transferTo: 'khoa nội tiết' },
      { id: '2', name: 'TRẦN VĂN MINH', age: '57', room: '', diagnosis: 'Đau thần kinh toạ/Thoát vị đĩa đệm cột sống thắt lưng/Thoái hoá cột sống thắt lưng/GERD/TD Hội chứng cánh thay cổ', transferTo: 'khoa YHCT' }
    ],
    progressPatients: [],
    newPatients: [
      { id: '1', name: 'NGUYỄN ĐÌNH TẤN', age: '65', room: '', diagnosis: 'Chẩn đoán bệnh chính: theo dõi thoát vị đĩa đệm cột sống/ hội chứng thần kinh toạ 2 bên. Chẩn đoán bệnh kèm: Đái tháo đường/ trào ngược dạ dày thực quản' },
      { id: '2', name: 'NGUYỄN KHẮC BÌNH', age: '58', room: '', diagnosis: 'Giãn phế quản / Viêm gan C' },
      { id: '3', name: 'VÕ ĐƯỜNG', age: '66', room: '', diagnosis: 'Chẩn đoán: Suy thận. Bệnh kèm:Tăng huyết áp/gút/Theo dõi suy tim' },
      { id: '4', name: 'TRẦN THỊ GIÁO', age: '77', room: '851', diagnosis: 'Viêm phổi nặng/ Đái tháo đường/ Gãy cổ xương đùi phải di lệch' },
      { id: '5', name: 'HOÀNG VĂN NGỌC', age: '39', room: '', diagnosis: 'Chẩn đoán: Bệnh chính: Áp xe gan nghi do ký sinh trùng bội nhiễm' },
      { id: '6', name: 'TRƯƠNG NHƯ HẢI', age: '67', room: '', diagnosis: 'Chẩn đoán: Viêm phế quản/ Trào ngược dạ dày thực quản/ K thanh quản đã xạ trị' },
      { id: '7', name: 'NGUYỄN QUANG HỢI', age: '83', room: '853', diagnosis: 'Chẩn đoan: Viêm phổi nặng - Viêm dạ dày cấp/ Suy kiệt' },
      { id: '8', name: 'ĐẶNG THỊ THIỆN', age: '56', room: '', diagnosis: 'Chẩn đoán: Đau ngực chưa rõ nguyên nhân/ Đám mờ 1/3 giữa ngoại vi phổi phải CRBC' },
      { id: '9', name: 'NGUYỄN HỮU THANH', age: '53', room: '', diagnosis: 'Chẩn đoán: TD hội chứng cai/ TD Xơ gan/ Viêm dạ dày ruột' },
      { id: '10', name: 'NGUYỄN THỊ CÚC', age: '57', room: '', diagnosis: 'Chẩn đoán: Tăng huyết áp, giãn tĩnh mạch chi dưới, phù chân trái nghi do bạch mạch' },
      { id: '11', name: 'NGUYỄN THỊ LỢI', age: '57', room: '', diagnosis: '-> Chẩn đoán vào viện: Tăng huyết áp/Đau đầu CRNN/Căng cơ' },
      { id: '12', name: 'ZHANG YANGYU', age: '40', room: '837', diagnosis: 'Đau ngực CRNN/ Dụng cụ kHX xương sườn trái' }
    ],
    otherIssues: 'An ninh trật tự ổn định, tài sản khoa phòng đầy đủ',
    signature: 'Huyền',
    createdAt: '2026-03-06T23:59:59Z'
  },
  {
    date: '2026-03-07',
    doctor: 'bác sĩ Đường',
    nurses: 'Xuân-Long',
    stats: { old: '76', in: '5', out: '14', transferDept: '1', transferHosp: '2', remaining: '64' },
    transferPatients: [
      { id: '1', name: 'HỒ XUÂN SỸ', age: '54', room: '', diagnosis: 'theo dõi u ác ở phổi chuyển bệnh viện Hữu Nghị Đa Khoa Nghệ An', transferTo: 'Bệnh viện Hữu Nghị Đa Khoa Nghệ An' },
      { id: '2', name: 'TRẦN THỊ GIÁO', age: '77', room: '', diagnosis: 'suy hô hấp cấp/ viêm phổi nặng/ gãy xương đùi phải/ THA/ ĐTĐ TYPE 2 chuyển bệnh viện Hữu Nghị Đa Khoa Nghệ An', transferTo: 'Bệnh viện Hữu Nghị Đa Khoa Nghệ An' },
      { id: '3', name: 'CAO HOÀNG ĐÔNG', age: '27', room: '', diagnosis: 'Trĩ / Thiếu máu chuyển khoa ngoại tổng hợp', transferTo: 'khoa ngoại tổng hợp' }
    ],
    progressPatients: [
      { id: '1', name: 'TRẦN THỊ GIÁO', room: '851', events: [{ id: '1', time: '', description: 'suy hô hấp cấp/ viêm phổi nặng/ gãy xương đùi phải/ THA/ ĐTĐ TYPE 2 , bệnh nhân khó thở, thở nhanh, tần số 40 lần/ phút, mệt nhiều, spo2 giảm : 80-85%' }] },
      { id: '2', name: 'LÊ THỊ ĐIỂM', room: '856', events: [{ id: '1', time: '', description: 'Bệnh nhân huyết áp 180/100mmHg-> thêm nifedipine' }] },
      { id: '3', name: 'HOÀNG KHẮC LIỆU', room: '', events: [{ id: '1', time: '', description: 'bệnh nhân vã mồ hôi, mệt nhiều, glucose mm: 3,3 mmol/l-> xử trí hạ đường huyết' }] }
    ],
    newPatients: [
      { id: '1', name: 'LƯU QUỐC LỘC', age: '41', room: '864', diagnosis: 'chẩn đoán bệnh : hen cấp' },
      { id: '2', name: 'TRẦN THỊ HUỆ', age: '68', room: '850', diagnosis: 'Chẩn đoán vào viện: Nhồi máu não, tăng huyết áp, rối loạn tiền đình, rối loạn lipid máu, cường giáp' },
      { id: '3', name: 'THÁI THỊ NGỌC', age: '67', room: '836', diagnosis: 'Chẩn đoán: tăng huyết áp, thoái hoá đa khớp, hội chứng cánh tay cổ, thiểu năng vỏ thượng thận' },
      { id: '4', name: 'ĐOÀN THỊ THẢO', age: '75', room: '850', diagnosis: 'Chẩn đoán bệnh chính: rối loạn tiền đình. Chẩn đoán bệnh kèm: đái tháo đường/ THA' },
      { id: '5', name: 'ZHANG YI', age: '38', room: '864', diagnosis: 'Chẩn đoán: Bệnh chính: Viêm dạ dày ruột cấp. Bệnh kèm: Viêm gan CRNN/ Suy thận chức năng' }
    ],
    otherIssues: 'An ninh trật tự ổn định, tài sản khoa phòng đầy đủ',
    signature: 'bác sĩ Đường',
    createdAt: '2026-03-07T23:59:59Z'
  },
  {
    date: '2026-03-08',
    doctor: 'Phạm Viết Thắng',
    nurses: 'Trúc- Thảo',
    stats: { old: '64', in: '8', out: '00', transferDept: '00', transferHosp: '00', remaining: '72' },
    transferPatients: [],
    progressPatients: [],
    newPatients: [
      { id: '1', name: 'VŨ XUÂN PHƯỢNG', age: '53', room: '854', diagnosis: 'Viêm phổi/ Viêm gan cấp/ Hạ Kali máu/ Loét dạ dày' },
      { id: '2', name: 'KHA THỊ KHIỂU', age: '55', room: '836', diagnosis: 'Tăng huyết áp/ Chóng mặt kịch phát lành tính/ Tăng lipid máu' },
      { id: '3', name: 'PHÙNG BÁ BÌNH', age: '30', room: '864', diagnosis: 'Chóng mặt kịch phát lành tính/ Đau đầu chưa rõ nguyên nhân/ Viêm dạ dày HP (+)' },
      { id: '4', name: 'NGUYỄN VIẾT TẦN', age: '79', room: '862', diagnosis: 'Zona thần kinh vùng trán/ bệnh phổi tắc nghẽn mãn tính/ Tăng huyết áp' },
      { id: '5', name: 'PHẠM THỊ HƯỜNG', age: '80', room: '850', diagnosis: 'Hạ Natri máu nặng/ Suy thượng thận cấp/ Viêm dạ dày - ruột/ Trào ngược dạ dày thực quản/ Theo dõi nhiễm khuẩn tiết niệu/ Tăng huyết áp' },
      { id: '6', name: 'NGUYỄN TRỌNG XUÂN', age: '53', room: '851', diagnosis: 'Viêm mô tế bào bàn chân trái/ Xơ gan mất bù Child C– cổ trướng – vàng da – rối loạn đông máu – giảm tiểu cầu' },
      { id: '7', name: 'TRẦN XUÂN QUYẾT', age: '45', room: '851', diagnosis: 'Sốt chưa rõ nguyên nhân/ Viêm gan' }
    ],
    otherIssues: 'An ninh trật tự ổn định, tài sản khoa phòng đầy đủ',
    signature: 'Phạm Viết Thắng',
    createdAt: '2026-03-08T23:59:59Z'
  },
  {
    date: '2026-03-09',
    doctor: 'Bs Trung',
    nurses: 'Quý-Trinh',
    stats: { old: '72', in: '19', out: '2', transferDept: '2', transferHosp: '2', remaining: '85' },
    transferPatients: [
      { id: '1', name: 'Phan Viết Đông', age: '49', room: '', diagnosis: 'Viêm gan C => BVHNĐK NA', transferTo: 'BVHNĐK NA' },
      { id: '2', name: 'Nguyễn Trọng Xuân', age: '53', room: '', diagnosis: 'Viêm mô tế bào cẳng chân P/Xơ gan Child C => BBHNĐK NA', transferTo: 'BBHNĐK NA' }
    ],
    progressPatients: [
      { id: '1', name: 'Trần Xuân Quyết', room: '851', events: [{ id: '1', time: '18h40', description: 'Sốt 39 độ, sốt nóng không có rét run => paracetamol uống (TT). 1h (10/3): Sốt 40 độ C, sốt nóng => paracetamol uống (TT)' }] },
      { id: '2', name: 'Nguyễn Thị Lợi', room: '850', events: [{ id: '1', time: '19h', description: 'Táo bón 4-5 ngày nay => Companity x 02 ống Uống' }] }
    ],
    newPatients: [
      { id: '1', name: 'Ngô Thị Tuyết', age: '51', room: '', diagnosis: 'U lành màng não. Bệnh kèm: Trào ngược dạ dày thực quản/ theo dõi loét dạ dày' },
      { id: '2', name: 'Hoàng Thị Vinh', age: '74', room: '', diagnosis: 'Tăng huyết áp, suy vỏ thượng thận do thuốc, đau lưng kèm đau dây thần kinh toạ, căng cơ quá mức, rối loạn lipid máu' },
      { id: '3', name: 'Lê Bá Lộc', age: '66', room: '', diagnosis: 'đau khớp gối/ thoái hoá đa khớp/ gout. Bệnh kèm: THA/ suy tuyến thượng thận/ trào ngược dạ dày thực quản' },
      { id: '4', name: 'Phạm Thị Lộc', age: '71', room: '', diagnosis: 'Rung nhĩ đáp ứng thất nhanh, suy tim, viêm gan, nhồi máu nội cũ, rối loạn lipid máu' },
      { id: '5', name: 'Phan Thị Quy', age: '75', room: '', diagnosis: 'Suy tim, bệnh tim thiếu máu cục bộ mạn tính, đặt máy tạo nhịp, rối loạn lipid máu' },
      { id: '6', name: 'Nguyễn Ngô Minh', age: '68', room: '', diagnosis: 'Viêm dạ dày/GERD/Táo bón/Bệnh phổi tắc nghẽn mạn tính' },
      { id: '7', name: 'Cao Thị Nhân', age: '92', room: '', diagnosis: 'Viêm phế quản/Viêm dạ dày/Trào ngược dạ dày thực quản/ Suy thận mạn/Rối loạn tiền đình' },
      { id: '8', name: 'Lê Thị Hà', age: '51', room: '', diagnosis: 'Thoái hoá khớp gối/Tràn dịch khớp gối trái/Viêm dạ dày' },
      { id: '9', name: 'Hoàng Trung Thông', age: '41', room: '', diagnosis: 'Loét hành tá tràng biến chứng xuất huyết mức độ nặng/Viêm gan do rượu' },
      { id: '10', name: 'Nguyễn Văn Nhị', age: '70', room: '', diagnosis: 'Tổn thương thuỳ trên phổi phải chưa rõ bản chất / Lao phổi cũ/ GERD' },
      { id: '11', name: 'Lê Thị Vẹn', age: '68', room: '', diagnosis: 'Gãy xẹp cấp thân L1, L5/Thoái hoá cột sống thắt lưng/Phình đĩa đệm cột sống thắt lưng có chèn ép rễ L5/ GERD/TD tăng huyết áp' },
      { id: '12', name: 'Nguyễn Xuân Nhã', age: '59', room: '', diagnosis: 'Nhồi máu não, tăng huyết áp, rối loạn tiền đình, rối loạn lipid máu' },
      { id: '13', name: 'Trần Thành Đồng', age: '83', room: '', diagnosis: 'TD Đợt cấp Suy tim/Rung nhĩ/COPD' },
      { id: '14', name: 'Nguyễn Thị Trường', age: '79', room: '', diagnosis: 'Tăng huyết áp/TD Suy tim' },
      { id: '15', name: 'Trần Thị Thi', age: '93', room: '', diagnosis: 'Suy tim phân suất tống máu giảm nhẹ/TD cường giáp' },
      { id: '16', name: 'Trần Văn Toán', age: '46', room: '', diagnosis: 'TD Hội chứng cai' },
      { id: '17', name: 'Trần Thị Huy', age: '91', room: '', diagnosis: 'Tăng huyết áp/Suy tim/Bệnh tim thiếu máu cục bộ' },
      { id: '18', name: 'Nguyễn Thị Nên', age: '76', room: '', diagnosis: 'Phù CRNN/TD Suy tim/TD Suy thận/ Tăng huyết áp/Di chứng yếu nửa người sau Xuất huyết não' },
      { id: '19', name: 'Bùi Thị Lê', age: '29', room: '', diagnosis: 'Sốt chưa rõ nguyên nhân/Đau cơ chưa rõ nguyên nhân/Tăng men gan/ Thai 20 tuần/' }
    ],
    otherIssues: 'An ninh trật tự ổn định, tài sản khoa phòng đầy đủ',
    signature: 'Bs Trung',
    createdAt: '2026-03-09T23:59:59Z'
  }
];
