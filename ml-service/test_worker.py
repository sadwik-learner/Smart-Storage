import unittest
from worker import decide

def data(rate=100):
    return dict(prediction=dict(values=[rate]*7,revision=0,generated='run',targets=[],model='ARIMA',start='2022-01-01',cutoff='2024-01-01'),
                pending=0, lift=0,limit=3,lead=5,stock=300,levels=[300]*84,
                sales=[80]*84,salesRevision=0,moq=48,cap=1981,
                policy=dict(safety_stock_policy='fixed_days',safety_days=1.5,safety_z_score=2.05,
                            lead_time_std_days=.6, ordering_cost=110.3,annual_holding_cost_per_unit=41.91))

class WorkerTests(unittest.TestCase):
    def test_scenario(self):
        x=data()
        self.assertEqual(decide(x)['status'],3)
        x.update(lift=40,limit=5)
        d=decide(x)
        self.assertEqual([d[k] for k in ('rate','daily','leadDemand','safety','point','status')],[100,140,700,210,910,0])
        self.assertGreater(d['qty'],0)
        self.assertEqual(d['rawForecast'],[100]*7)
    def test_empty(self):
        for stock in (0,100):
            d=decide(dict(data(0),stock=stock))
            self.assertIsNone(d['cover'])
            self.assertEqual(d['qty'],0)
        self.assertEqual(decide(dict(data(),stock=0))['status'],2)
    def test_constraints(self):
        for fields in [dict(stock=100,cap=99),dict(stock=100,cap=120),dict(moq=2000),dict(pending=2),dict(salesRevision=1)]:
            self.assertEqual(decide({**data(),**fields})['qty'],0)
        self.assertEqual(decide(data(1e6))['qty'],1681)
    def test_invalid(self):
        for x in [dict(data(),lead=0),dict(data(),lead=9),data(float('nan')),data(-1),data(float('inf'))]:
            with self.assertRaises(ValueError):
                decide(x)
        x=data()
        x['policy']['annual_holding_cost_per_unit']=0
        with self.assertRaises(ValueError):
            decide(x)

