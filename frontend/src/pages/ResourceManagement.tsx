import React, { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, Select, Card, message, Space } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import api from '../api/api';
import { Resource, ResourceType } from '../types';

const ResourceManagement = () => {
  const [resources, setResources] = useState<Resource[]>([]);
  const [types, setTypes] = useState<ResourceType[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<ResourceType | null>(null);
  const [form] = Form.useForm();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [resRes, typeRes] = await Promise.all([
        api.get('/resources'),
        api.get('/resource-types')
      ]);
      setResources(resRes.data);
      setTypes(typeRes.data);
    } catch (err) {
      message.error('Không thể tải dữ liệu từ Server');
    }
  };

  const onTypeChange = (typeId: number) => {
    const type = types.find(t => t.id === typeId);
    setSelectedType(type || null);
  };

  const handleSave = async (values: any) => {
    try {
      await api.post('/resources', values);
      message.success('Tạo tài nguyên động thành công!');
      setIsModalOpen(false);
      form.resetFields();
      loadData();
    } catch (err) {
      message.error('Lỗi khi lưu tài nguyên');
    }
  };

  return (
    <Card title="Quản lý Tài nguyên (Metadata-driven)">
      <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsModalOpen(true)} style={{ marginBottom: 16 }}>
        Thêm tài nguyên
      </Button>
      
      <Table 
        dataSource={resources} 
        columns={[
          { title: 'Tên tài nguyên', dataIndex: 'name', key: 'name' },
          { title: 'Giá cơ bản', dataIndex: 'basePrice', render: (price) => `${price.toLocaleString()} VND` },
          { title: 'Trạng thái', dataIndex: 'status', key: 'status' },
        ]} 
        rowKey="id" 
      />

      <Modal 
        title="Cấu hình tài nguyên mới" 
        open={isModalOpen} 
        onOk={() => form.submit()} 
        onCancel={() => setIsModalOpen(false)}
        width={700}
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Space style={{ display: 'flex' }} align="baseline">
            <Form.Item name="name" label="Tên tài nguyên" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="basePrice" label="Giá gốc (VND)" rules={[{ required: true }]}><InputNumber style={{ width: 200 }} /></Form.Item>
          </Space>

          <Form.Item name="typeId" label="Loại tài nguyên (Dùng để lấy Metadata)" rules={[{ required: true }]}>
            <Select placeholder="Chọn loại..." onChange={onTypeChange}>
              {types.map(t => <Select.Option key={t.id} value={t.id}>{t.name}</Select.Option>)}
            </Select>
          </Form.Item>

          {/* PHẦN QUAN TRỌNG: RENDER FORM ĐỘNG TỪ JSONB SCHEMA */}
          {selectedType && (
            <Card type="inner" title={`Thông tin bổ sung cho ${selectedType.name}`}>
              {Object.entries(selectedType.attributeSchema).map(([key, schema]: [string, any]) => (
                <Form.Item key={key} name={['attributes', key]} label={schema.label} rules={[{ required: schema.required }]}>
                  {schema.type === 'select' ? (
                    <Select options={schema.options?.map((o: string) => ({ label: o, value: o }))} />
                  ) : schema.type === 'number' ? (
                    <InputNumber style={{ width: '100%' }} />
                  ) : (
                    <Input />
                  )}
                </Form.Item>
              ))}
            </Card>
          )}
        </Form>
      </Modal>
    </Card>
  );
};

export default ResourceManagement;