import Header from '@/components/landing/Header'
import Hero from '@/components/landing/Hero'
import HowItWorks from '@/components/landing/HowItWorks'
import Fees from '@/components/landing/Fees'
import ForVendors from '@/components/landing/ForVendors'
import ForDrivers from '@/components/landing/ForDrivers'
import CTA from '@/components/landing/CTA'
import Footer from '@/components/landing/Footer'

export default function HomePage() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <HowItWorks />
        <Fees />
        <ForVendors />
        <ForDrivers />
        <CTA />
      </main>
      <Footer />
    </>
  )
}
